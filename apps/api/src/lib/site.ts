/**
 * The facts that change from one customer's app to the next. Core code (auth, emails, notices, posts, visits,
 * dashboard) reads them from here, never as literals, so a new app edits this one file.
 */
export const SITE = {
  /** The app's name in emails and on the passkey prompt. */
  name: { ja: "葛城修験", en: "Katsuragi Shugen" },
  /** Start of downloaded file names, e.g. `<prefix>-my-data.json`. */
  filePrefix: "katsuragi",
  /** Where the trails are: "today", dates in emails and daily counts all use this zone. */
  timeZone: "Asia/Tokyo",
} as const;

/** Today's date (YYYY-MM-DD) in the site's time zone. */
export const siteToday = (now: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: SITE.timeZone }).format(now);
