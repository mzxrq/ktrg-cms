// Stamp rallies as the stamp page shows them: one rally for the 28 sutra mounds (a mound with two places is one
// slot), and one rally per course (19). Pure functions, unit-tested; the data comes from lib/content.ts.

export interface RallySlot {
  id: string;
  /** The place in this rally, 1, 2, 3 ... */
  number: number;
  nameJa: string;
  nameEn: string | null;
  /** null when the visitor is not signed in. */
  stamped: boolean | null;
}

export interface RallyItem {
  id: string;
  /** "mounds" and "course" are the sample rallies; "rally" is any rally the CMS publishes (a list of places or of courses). */
  kind: "mounds" | "course" | "rally";
  /** 0 for the mound rally, the course number (1 to 19) for a course. */
  order: number;
  nameJa: string;
  nameEn: string | null;
  /** The course's page; null for the mound rally. */
  routeId: string | null;
  /** Every course the rally runs through (one for a course rally, many for the mound rally), in the order of its places. */
  routeIds: string[];
  total: number;
  /** Stamps held; null when not signed in. */
  stamped: number | null;
  /** ISO time of the visitor's latest stamp in this rally; null if none or signed out. */
  lastStampedAt: string | null;
  slots: RallySlot[];
}

/** A rally with no places yet (a course whose spots are not published) is shown as 準備中. */
export const isSoon = (rally: RallyItem) => rally.total === 0;

/** The first place not yet stamped, or undefined when all are (or the visitor is signed out). */
export function nextSlot(rally: RallyItem): RallySlot | undefined {
  if (rally.stamped === null) return undefined;
  return rally.slots.find((s) => s.stamped === false);
}

/** The stamped place numbers, for the stamp grid. */
export function stampedNumbers(rally: RallyItem): Set<number> {
  return new Set(rally.slots.filter((s) => s.stamped === true).map((s) => s.number));
}
