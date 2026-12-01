import { inArray, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { photoDetails } from "../db/schema";

/**
 * A photo's own details (user, 2026-12-01): set once in the photo library and filled into any form that picks the photo.
 * `credit` is who took it or where it is from (撮影者・出典), `sourceUrl` the page it came from, the names what it shows.
 */
export interface PhotoDetail {
  url: string;
  credit: string | null;
  sourceUrl: string | null;
  nameJa: string | null;
  nameEn: string | null;
}
export type PhotoDetailFields = Omit<PhotoDetail, "url">;

const FIELDS = ["credit", "sourceUrl", "nameJa", "nameEn"] as const;
const blankToNull = (v: string | null | undefined) => (v?.trim() ? v.trim() : null);
const clean = (p: Partial<PhotoDetail> & { url: string }): PhotoDetail => ({
  url: p.url.trim(),
  credit: blankToNull(p.credit),
  sourceUrl: blankToNull(p.sourceUrl),
  nameJa: blankToNull(p.nameJa),
  nameEn: blankToNull(p.nameEn),
});

/** A saved row's photos: its main photo (photoUrl with its credit, source and name) and its photo list, if it has them. */
export function photosOf(row: {
  photoUrl?: string | null;
  photoCredit?: string | null;
  photoSourceUrl?: string | null;
  photoNameJa?: string | null;
  photoNameEn?: string | null;
  photos?: readonly { url: string; credit: string | null; sourceUrl: string | null; nameJa?: string | null; nameEn?: string | null }[] | null;
}): PhotoDetail[] {
  const main = row.photoUrl ? [{ url: row.photoUrl, credit: row.photoCredit ?? null, sourceUrl: row.photoSourceUrl ?? null, nameJa: row.photoNameJa ?? null, nameEn: row.photoNameEn ?? null }] : [];
  return [...main, ...(row.photos ?? [])].map(clean).filter((p) => p.url !== "");
}

/**
 * What a form save leaves in a photo's details: the newest non-empty value wins, a blank never erases one (user,
 * 2026-12-01). Photos listed twice in one save merge in order, so the later one wins.
 */
export function mergeDetails(before: PhotoDetailFields | undefined, next: PhotoDetailFields): PhotoDetailFields {
  return Object.fromEntries(FIELDS.map((f) => [f, next[f] ?? before?.[f] ?? null])) as PhotoDetailFields;
}

const byUrl = (photos: readonly PhotoDetail[]) => {
  const out = new Map<string, PhotoDetailFields>();
  for (const p of photos.map(clean)) if (p.url) out.set(p.url, mergeDetails(out.get(p.url), p));
  return out;
};

/** Remembers the details a form saved with its photos, in the save's own transaction (one statement). */
export async function rememberPhotos(q: Pick<Db, "insert">, photos: readonly PhotoDetail[]): Promise<void> {
  const rows = [...byUrl(photos)].filter(([, d]) => FIELDS.some((f) => d[f] !== null)).map(([url, d]) => ({ url, ...d }));
  if (rows.length === 0) return;
  // coalesce(new, old): a value the form has wins, a blank keeps what was there. Each url once (Postgres refuses two in one statement).
  await q
    .insert(photoDetails)
    .values(rows)
    .onConflictDoUpdate({
      target: photoDetails.url,
      set: {
        credit: sql`coalesce(excluded.credit, ${photoDetails.credit})`,
        sourceUrl: sql`coalesce(excluded.source_url, ${photoDetails.sourceUrl})`,
        nameJa: sql`coalesce(excluded.name_ja, ${photoDetails.nameJa})`,
        nameEn: sql`coalesce(excluded.name_en, ${photoDetails.nameEn})`,
        updatedAt: sql`now()`,
      },
    });
}

/** A saved course, waypoint or place, after its photos' details are remembered (call inside the save's transaction). */
export async function remembered<T extends Parameters<typeof photosOf>[0]>(tx: Pick<Db, "insert">, row: T): Promise<T> {
  await rememberPhotos(tx, photosOf(row));
  return row;
}

export interface PhotoDetailsStore {
  /** The details of these photos (those that have any). */
  read(urls: readonly string[]): Promise<Map<string, PhotoDetailFields>>;
  /** The library's edit: the details become exactly these (a blank clears that one). */
  save(detail: PhotoDetail): Promise<PhotoDetail>;
}

export function createDrizzlePhotoDetailsStore(db: Db): PhotoDetailsStore {
  return {
    async read(urls) {
      if (urls.length === 0) return new Map();
      const rows = await db.select().from(photoDetails).where(inArray(photoDetails.url, [...urls]));
      return new Map(rows.map(({ url, credit, sourceUrl, nameJa, nameEn }) => [url, { credit, sourceUrl, nameJa, nameEn }]));
    },
    async save(detail) {
      const d = clean(detail);
      const { url, ...fields } = d;
      await db
        .insert(photoDetails)
        .values(d)
        .onConflictDoUpdate({ target: photoDetails.url, set: { ...fields, updatedAt: sql`now()` } });
      return d;
    },
  };
}

/** In memory, for tests: the same rules as the database store and rememberPhotos. */
export function createMemoryPhotoDetailsStore() {
  const rows = new Map<string, PhotoDetailFields>();
  const store: PhotoDetailsStore = {
    async read(urls) {
      return new Map(urls.flatMap((u) => (rows.has(u) ? [[u, rows.get(u)!] as const] : [])));
    },
    async save(detail) {
      const d = clean(detail);
      const { url, ...fields } = d;
      rows.set(url, fields);
      return d;
    },
  };
  const remember = (photos: readonly PhotoDetail[]) => {
    for (const [url, d] of byUrl(photos)) if (FIELDS.some((f) => d[f] !== null)) rows.set(url, mergeDetails(rows.get(url), d));
  };
  return { store, rows, remember };
}
