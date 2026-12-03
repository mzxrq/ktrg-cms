import type { Result } from "../content/content-types";
import type { Finished } from "../stamps/stamp-types";
import type { AlsoStamped, Reading, StampService } from "../stamps/stamp-service";
import { withTravel, type Fix } from "../stamps/travel";
import { decodeGuest, encodeGuest, GUEST_MAX, type GuestStamp } from "./guest-cookie";

/**
 * Stamps without an account. The place checks are the account's own (stamp-service `check`: open, close enough, accurate
 * enough), so a guest cannot stamp anywhere an account could not. What is kept is the signed cookie (guest-cookie.ts), not a
 * database row: nothing about the visitor is stored here. After sign-up or login `claim` moves the stamps to the account.
 */
export function createGuestService({ stamps, secret, now = () => new Date() }: { stamps: StampService; secret: string; now?: () => Date }) {
  const list = (cookie: string | null | undefined) => decodeGuest(cookie, secret);

  return {
    list,

    /** The guest's stamps with the course each belongs to; a place that is no longer a stamp place is left out. */
    async listWithRoutes(cookie: string | null | undefined) {
      const held = list(cookie);
      const places = await stamps.stampPlaces(held.map((s) => s.spotId));
      return held.flatMap((s) => {
        const place = places.get(s.spotId);
        return place ? [{ spotId: s.spotId, routeId: place.routeId, createdAt: new Date(s.at * 1000) }] : [];
      });
    },

    async collect(cookie: string | null | undefined, r: Reading): Promise<Result<{ spotId: string; createdAt: Date; flagged: boolean; alreadyStamped: boolean; finished: Finished; also: AlsoStamped[]; atPlace?: true; cookie: string }>> {
      const checked = await stamps.check(r);
      if (!checked.ok) return checked;
      const held = list(cookie);
      const finished: Finished = { routeIds: [], rallyIds: [] }; // finishing a course or rally is an account's: no certificate here
      const at = Math.floor(now().getTime() / 1000);
      const next: GuestStamp[] = [...held];
      // This place, then every place the same press stamps (遥拝 links), as far as the cookie has room.
      const add = (spotId: string, flagged: boolean): boolean | "full" => {
        if (next.some((s) => s.spotId === spotId)) return false;
        if (next.length >= GUEST_MAX) return "full";
        next.push({ spotId, at, flagged });
        return true;
      };
      const mine = held.find((s) => s.spotId === r.spotId);
      if (!mine && add(r.spotId, checked.value.flagged) === "full") return { ok: false, reason: "guest_full" };
      const also: AlsoStamped[] = [];
      for (const o of r.alone ? [] : await stamps.linked(r, checked.value.spot)) {
        const added = add(o.spot.id, o.flagged);
        if (added !== "full") also.push({ spotId: o.spot.id, nameJa: o.nameJa, nameEn: o.nameEn, alreadyStamped: !added });
      }
      const createdAt = mine ? new Date(mine.at * 1000) : new Date(at * 1000);
      return { ok: true, value: { spotId: r.spotId, createdAt, flagged: mine ? mine.flagged : checked.value.flagged, alreadyStamped: !!mine, finished, also, ...(checked.value.atPlace ? { atPlace: true as const } : {}), cookie: encodeGuest(next, secret) } };
    },

    /** The cookie's own value, to be kept as a backup (empty when there are no stamps). */
    backup(cookie: string | null | undefined): string {
      const held = list(cookie);
      return held.length > 0 ? encodeGuest(held, secret) : "";
    },

    /** Adds the stamps of a backup to the ones this browser holds (a place held in both keeps its earlier time). Null for a code that is not ours. */
    restore(cookie: string | null | undefined, code: string): { cookie: string; restored: number; total: number } | null {
      const backup = decodeGuest(code, secret);
      if (backup.length === 0) return null;
      const merged = new Map(list(cookie).map((s) => [s.spotId, s]));
      let restored = 0;
      for (const s of backup) {
        const have = merged.get(s.spotId);
        if (!have) restored++;
        if (!have || s.at < have.at) merged.set(s.spotId, s);
      }
      const all = [...merged.values()].sort((a, b) => a.at - b.at).slice(0, GUEST_MAX);
      return { cookie: encodeGuest(all, secret), restored, total: all.length };
    },

    /** Moves the guest's stamps to the account, dated when they were earned (a place the account already holds is left as it is). Returns how many were new. */
    async claim(userId: string, cookie: string | null | undefined): Promise<{ added: number; already: number }> {
      const held = list(cookie);
      const places = await stamps.stampPlaces(held.map((s) => s.spotId));
      // The stamps were checked one by one on the phone's cookie, so the walk between them is judged here, oldest first.
      let prev: Fix | null = null;
      const items = held
        .filter((s) => places.has(s.spotId))
        .sort((a, b) => a.at - b.at)
        .map((s) => {
          const place = places.get(s.spotId)!;
          const here: Fix = { lat: place.lat, lng: place.lng, at: new Date(s.at * 1000) };
          const { flagged, flagReason } = withTravel({ flagged: s.flagged, flagReason: s.flagged ? "low_accuracy" : null }, prev, here);
          prev = here;
          return { spotId: s.spotId, flagged, flagReason, createdAt: here.at };
        });
      return stamps.awardMany(userId, items);
    },
  };
}

export type GuestService = ReturnType<typeof createGuestService>;
