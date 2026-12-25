import type { MetadataRoute } from "next";
import { fetchPublicRallies, fetchPublicRoute } from "@/lib/api-content";
import { listPlaces, listRoutes } from "@/lib/content";
import { customPages } from "@/lib/page-text-server";
import { listPosts } from "@/lib/posts";
import { siteOrigin } from "@/lib/site";

// The pages a search engine may list: the home page, the routes, and the help and legal pages.
// One address per page: the language follows the visitor, not the address.
// Pages for one person (stamps, profile, login, settings) are left out.
const PAGES = ["", "/map", "/routes", "/grading", "/blog", "/places", "/rallies", "/notices", "/story", "/sitemap", "/guide", "/faq", "/contact", "/licenses", "/terms", "/privacy"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const [routes, posts, places, rallies, pages] = await Promise.all([listRoutes(), listPosts(), listPlaces(), fetchPublicRallies(), customPages()]);
  const ready = routes.filter((r) => r.status === "ready");
  // No list of every stop, so ask each course (as /map does); a stop on two courses is listed once.
  const courses = await Promise.all(ready.map((r) => fetchPublicRoute(r.id)));
  const spotIds = new Set(courses.flatMap((c) => c?.spots.map((s) => s.id) ?? []));
  const paths = [
    ...PAGES,
    ...ready.flatMap((r) => [`/routes/${r.id}`, `/routes/${r.id}/access`]),
    ...[...spotIds].map((id) => `/spots/${id}`),
    ...(rallies ?? []).map((r) => `/rallies/${r.id}`),
    ...pages.map((p) => `/p/${p.slug}`),
    ...posts.map((p) => `/blog/${p.id}`),
    ...places.filter((p) => p.status !== "gone").map((p) => `/places/${p.id}`),
  ];
  return paths.map((path) => ({ url: `${origin}${path}` }));
}
