import Link from "next/link";
import { NoStampChip } from "./StopParts";
import { useId, type ReactNode } from "react";
import { Trans } from "@lingui/react/macro";
import type { RoutePoint, SpotListItem } from "@/lib/content";
import { pickText } from "@/lib/pick-text";
import { plainRich } from "@/lib/rich-text";
import type { NodeState } from "@/lib/ribbon";
import { shownMinutes, type CourseLeg } from "@/lib/course-legs";
import type { WalkRow } from "@/lib/route-stops";
import { ChevronIcon } from "./icons";
import { useAboutTime } from "./JourneyFacts";
import { Localized } from "./Localized";
import { PointKindName } from "./PointKindName";
import { RoutePhoto } from "./RoutePhoto";
import { StatusWord } from "./StatusWord";
import { SideWord, StampElsewhere } from "@/components/SideWord";
import { TrailNode } from "./TrailNode";
import { offersNoStamp } from "@/lib/spot-status";

// The places of one route, drawn like the trail on the route list: a numbered node per place and a line between them, so
// the list reads as the order of the walk. Every place has its own page. A stamp place's node shows its state (seal =
// stamped, ring = not yet, plain ring when signed out, dashed ring = closed right now); a place without a stamp (a toilet,
// a station ...) has a plain ring and is marked "no stamp". A side trip (寄り道) has no number, only a small dashed dot.
// Each is a card: a small photo beside the name, the start of its description and, when it is not open, the editor's note, so the walk reads on
// this one page without opening each place (older visitors would rather scroll than tap in and back). The start and the goal carry a badge; a walk that comes
// back to its start lists that place again at the end as the goal (both rows lead to its one page, with the same stamp).
// Between two places on the way: how far it is along the line (or the boat or bus ride the editor gave).
// With `legs` (行き方, /routes/[id]/access) it is the short version: no photos or descriptions, and each leg says its time, its climb and
// its junctions.

const COLUMN = "3.25rem"; // the node column; the line runs through its middle
const NODE_CENTER = "2.125rem"; // the row has 0.75rem above the 44 px node

function nodeFor(spot: SpotListItem): NodeState {
  if (offersNoStamp(spot.status)) return "soon";
  if (spot.stamped === null) return "neutral";
  return spot.stamped ? "complete" : "notStarted";
}

function Segment({ done, from, to }: { done: boolean; from: string; to: string }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute -translate-x-1/2 border-l-4 ${done ? "border-moss" : "border-line"}`}
      style={{ left: `calc(${COLUMN} / 2)`, top: from, bottom: to }}
    />
  );
}

/** A dot for a place with no number: dashed for a side trip, solid for a place without a stamp. */
function SideNode({ solid = false }: { solid?: boolean }) {
  return (
    <span aria-hidden="true" className="grid size-11 place-items-center">
      <span className={`size-5 rounded-full border-[3px] border-line bg-paper ${solid ? "" : "border-dashed"}`} />
    </span>
  );
}

/** The photo beside the name, and what there is to say about the place under both. */
function Card({ photo, below, children }: { photo: string | null; below: ReactNode; children: ReactNode }) {
  const chevron = (
    <span className="shrink-0 self-end text-muted">
      <ChevronIcon />
    </span>
  );
  return (
    <span className="my-1.5 block overflow-hidden rounded-lg bg-surface group-hover:bg-[color-mix(in_srgb,var(--color-muted)_14%,var(--color-surface))]">
      <span className="flex items-center gap-3 p-3">
        {photo ? (
          <span className="relative block size-20 shrink-0 self-start overflow-hidden rounded-lg">
            <RoutePhoto src={photo} alt="" />
          </span>
        ) : null}
        <span className="min-w-0 flex-1">{children}</span>
        {below ? null : chevron}
      </span>
      {below ? (
        <span className="flex gap-3 px-3 pb-3">
          <span className="min-w-0 flex-1">{below}</span>
          {chevron}
        </span>
      ) : null}
    </span>
  );
}

const chip = "rounded-lg border-2 border-dashed border-line px-2 text-base font-bold";

const ROLE_BADGE = { start: "", goal: "badge-goal", turnaround: "badge-goal" } as const;

export function StopList({ rows, hrefFor, locale, legs }: { rows: WalkRow[]; hrefFor: (id: string) => string; locale: string; legs?: (CourseLeg | null)[] }) {
  const ids = useId();
  // The walk so far: the line is moss up to the last stamped place.
  const stampedUpTo = rows.reduce<boolean[]>((acc, { stop: s }) => [...acc, s.type === "stamp" ? s.spot.stamped === true : (acc[acc.length - 1] ?? false)], []);
  return (
    <ol className="list-in">
      {rows.map(({ stop, key, role, legKm }, index) => {
        const hasNext = index < rows.length - 1;
        const doneAbove = index > 0 && stampedUpTo[index - 1] === true;
        const done = stampedUpTo[index] === true;
        const before = rows[index - 1]?.stop;
        const item = stop.type === "stamp" ? stop.spot : stop.point;
        const name = pickText(locale, item.nameJa, item.nameEn);
        const description = legs ? null : pickText(locale, item.descriptionJa ?? null, item.descriptionEn ?? null);
        const photo = legs ? null : (item.photoUrl ?? null);
        const sideTrip = item.stopBy === true;
        const node =
          stop.number !== null && stop.type === "stamp" ? <TrailNode state={nodeFor(stop.spot)} order={stop.number} share={0} /> : <SideNode solid={!sideTrip} />;
        return (
          <li key={key} className="relative">
            {hasNext ? <Segment done={done} from={NODE_CENTER} to="0" /> : null}
            <div className="relative">
              {index > 0 ? <Segment done={doneAbove} from="0" to={`-${NODE_CENTER}`} /> : null}
              {legs ? <TimedLeg leg={legs[index] ?? null} locale={locale} /> : <Leg km={legKm} spot={stop.type === "stamp" && before?.type === "stamp" ? stop.spot : null} />}
            </div>
            {/* Named by the place name alone: the whole card stays one big tap target, but a screen reader does not read the description as the link's name. */}
            <Link href={hrefFor(item.id)} data-stop={item.id} aria-labelledby={`${ids}-${index}`} className="tap-target group relative grid items-start" style={{ gridTemplateColumns: `${COLUMN} 1fr` }}>
              <span className="flex justify-center pt-3">{node}</span>
              <Card
                photo={photo}
                below={
                  description?.text.trim() || (item.status ?? "open") !== "open" || (stop.type === "stamp" && stop.spot.stamped) ? (
                    <>
                      {stop.type === "stamp" ? <StampMeta spot={stop.spot} locale={locale} /> : <PointMeta point={stop.point} locale={locale} />}
                      {description?.text.trim() ? (
                        // A long description stops after two lines with "…": the whole card opens the stop's page, which has all of it
                        // (2026-11-16, user: no "read more" words, the card itself invites the tap).
                        <span className="line-clamp-2 whitespace-pre-line text-lg leading-7">
                          <span lang={description.lang}>{plainRich(description.text)}</span>
                        </span>
                      ) : null}
                    </>
                  ) : null
                }
              >
                {role ? (
                  <span className={`badge-ruri badge-small mb-1 ${ROLE_BADGE[role]}`}>
                    {role === "start" ? <Trans>スタート</Trans> : role === "goal" ? <Trans>ゴール</Trans> : <Trans>折り返し</Trans>}
                  </span>
                ) : null}
                <span id={`${ids}-${index}`} className="block text-xl font-bold leading-snug">
                  <Localized value={name} />
                </span>
                {stop.type === "point" || sideTrip ? (
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    {stop.type === "point" ? (
                      <>
                        <NoStampChip />
                        <span className="text-lg text-muted">
                          <PointKindName kind={stop.point.kind} />
                        </span>
                      </>
                    ) : null}
                    {sideTrip ? (
                      <span className={chip}>
                        <SideWord item={item} locale={locale} />
                      </span>
                    ) : null}
                  </span>
                ) : null}
                {stop.type === "stamp" ? <StampElsewhere item={stop.spot} locale={locale} className="mt-1 block text-lg font-bold" /> : null}
              </Card>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Between two rows: how far from the place before. A boat, bus or train ride the editor set between two stamp places is
 * said as that ride; otherwise the distance along the line, with the walking time when the editor's leg gives one.
 */
function Leg({ km, spot }: { km: number | null; spot: SpotListItem | null }) {
  const minutes = spot?.fromPrev?.minutes;
  const mode = spot?.fromPrev?.mode;
  const ride = minutes !== undefined && mode !== undefined; // no mode = on foot
  const shownKm = km ?? (spot?.fromPrev && mode === undefined ? spot.fromPrev.km : null);
  if (!ride && shownKm === null) return null;
  return (
    <p className="text-base text-muted tabular-nums" style={{ paddingLeft: COLUMN }}>
      {ride ? (
        <RideWord mode={mode} minutes={minutes} />
      ) : minutes !== undefined ? (
        <Trans>{shownKm} km・徒歩約{minutes}分</Trans>
      ) : (
        <Trans>{shownKm} km</Trans>
      )}
    </p>
  );
}

function RideWord({ mode, minutes }: { mode: "ferry" | "bus" | "train" | "other"; minutes: number }) {
  return mode === "ferry" ? (
    <Trans>フェリーで約{minutes}分</Trans>
  ) : mode === "bus" ? (
    <Trans>バスで約{minutes}分</Trans>
  ) : mode === "train" ? (
    <Trans>電車で約{minutes}分</Trans>
  ) : (
    <Trans>乗り物で約{minutes}分</Trans>
  );
}

/** A climb worth a warning before a leg. */
const STEEP_LEG_M = 100;

/** The leg as 行き方 tells it: the ride, then the walk with its time (to 5 minutes) and a big climb, then what to watch for. */
function TimedLeg({ leg, locale }: { leg: CourseLeg | null; locale: string }) {
  const about = useAboutTime();
  if (!leg) return null;
  const { walk, rides, notes } = leg;
  const km = walk ? Math.max(0.1, Math.round(walk.km * 10) / 10) : 0;
  const time = walk ? about(shownMinutes(walk.min)) : "";
  const climb = walk ? Math.round(walk.climbM / 10) * 10 : 0;
  return (
    <div className="flex flex-col gap-1 py-1 text-lg text-muted tabular-nums" style={{ paddingLeft: COLUMN }}>
      {rides.map((r, i) => (r.minutes === undefined ? null : <p key={i}><RideWord mode={r.mode} minutes={r.minutes} /></p>))}
      {walk ? (
        <p>
          {climb >= STEEP_LEG_M ? (
            <Trans>
              徒歩 {km} km・{time}・登り{climb}m
            </Trans>
          ) : (
            <Trans>
              徒歩 {km} km・{time}
            </Trans>
          )}
        </p>
      ) : null}
      {notes.map((p) => {
        const words = pickText(locale, p.descriptionJa ?? null, p.descriptionEn ?? null);
        return (
          <div key={p.id} className="my-1 rounded-lg border border-line bg-paper p-3 leading-7 text-ink">
            <p className="font-bold">
              <PointKindName kind={p.kind} />: <Localized value={pickText(locale, p.nameJa, p.nameEn)} />
            </p>
            {words?.text.trim() ? (
              <p lang={words.lang} className="whitespace-pre-line">
                {plainRich(words.text)}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/**
 * A place without a stamp says its status only when it is not simply open (案内のみ, 閉鎖中, 注意), with the editor's note:
 * an open toilet or turn needs no "開放中" (2026-11-17, user: an 案内のみ place read as open on the map).
 */
function PointMeta({ point, locale }: { point: RoutePoint; locale: string }) {
  const status = point.status ?? "open";
  if (status === "open") return null;
  const note = pickText(locale, point.statusNoteJa ?? null, point.statusNoteEn ?? null);
  return (
    <>
      <span className="mb-1 flex text-lg">
        <StatusWord status={status} />
      </span>
      {note && note.text.trim() ? (
        <span lang={note.lang} className="mb-2 block rounded-lg bg-paper p-3 text-lg leading-7">
          {note.text}
        </span>
      ) : null}
    </>
  );
}

/** The stamp once collected, and the status with the editor's note when the place is not simply open: said on every place, the one closed place was lost among them. */
function StampMeta({ spot, locale }: { spot: SpotListItem; locale: string }) {
  if (spot.status === "open" && spot.stamped !== true) return null;
  const note = spot.status === "open" ? null : pickText(locale, spot.statusNoteJa ?? null, spot.statusNoteEn ?? null);
  return (
    <>
    <span className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-lg">
      {spot.status === "open" ? null : <StatusWord status={spot.status} />}
      {spot.stamped === true ? (
        <span className="font-bold text-ink">
          <Trans>スタンプ済み</Trans>
        </span>
      ) : null}
    </span>
    {note && note.text.trim() ? (
      <span lang={note.lang} className="mb-2 block rounded-lg bg-paper p-3 text-lg leading-7">
        {note.text}
      </span>
    ) : null}
    </>
  );
}
