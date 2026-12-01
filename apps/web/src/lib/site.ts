/** The site's public address (no trailing slash), for the sitemap and robots.txt. Set SITE_URL in production. */
export function siteOrigin(env: Record<string, string | undefined> = process.env): string {
  return (env.SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

/**
 * The facts that change from one customer's app to the next, for the web side. The same values as the API's
 * apps/api/src/lib/site.ts (site.test.ts keeps the two equal). Names shown in pages are Lingui messages, so they
 * live in the catalogs; this one is for places with no translation, like the home-screen manifest.
 */
export const SITE = {
  name: { ja: "葛城修験", en: "Katsuragi Shugen" },
  /** Where the trails are: dates and times on the site are shown in this zone. */
  timeZone: "Asia/Tokyo",
} as const;
