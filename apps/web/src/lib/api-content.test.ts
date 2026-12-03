import { pickFeatured } from "./rally-model";
import { afterEach, describe, expect, test } from "bun:test";
import {
  areaFromBounds,
  fetchPublicPosts,
  fetchPublicRoutes,
  ralliesFromApi,
  isEmptyRoute,
  placeItemFromApi,
  routeDetailFromApi,
  routePointFromApi,
  routeSummaryFromApi,
  sketchFromPoints,
  spotDetailFromApi,
} from "./api-content";
import type { PublicRoute, PublicSpot } from "./api-content-types";

const route = (over: Partial<PublicRoute> = {}): PublicRoute => ({
  id: "r1", nameJa: "甲山から孝子越え", nameEn: null, descriptionJa: null, descriptionEn: null, distanceKm: 9.3, elevationGainM: 379,
  difficulty: null, nameKana: null, physicalLevel: null, technicalLevel: null, expectedTimeMin: null, prefecture: "wakayama", municipalities: ["和歌山市"], videoUrl: null, historyJa: null, historyEn: null, accessJa: null, accessEn: null, adviceJa: null, adviceEn: null, photoUrl: null, sortOrder: 2,
  status: "ready", publishedSpotCount: 2, sketch: [[135, 34], [135.01, 34.01]], line: null,
  bounds: { west: 135, south: 34, east: 135.1, north: 34.05 }, ...over,
});
const spot = (over: Partial<PublicSpot> = {}): PublicSpot => ({
  id: "s1", routeId: "r1", nameJa: "虎島の経塚", nameEn: null, descriptionJa: null, descriptionEn: null,
  position: { lat: 34.3, lng: 135.1, verified: true }, radiusM: 50, kind: "mound", stampable: true, photoUrl: null, status: "open", statusNoteJa: null, statusNoteEn: null,
  statusUpdatedAt: null, sortOrder: 1, ...over,
});

describe("a route answered before the cities list existed", () => {
  // The site keeps API answers for a while (revalidate), so right after a deploy a cached answer can lack the field.
  test("shows no cities instead of failing the page", () => {
    const old = route({ municipalities: undefined } as unknown as Partial<PublicRoute>);
    expect(routeSummaryFromApi(old, 1).municipalities).toEqual([]);
  });
});

describe("area from the line's box", () => {
  test("centre and size in metres, never smaller than a tappable shape", () => {
    const a = areaFromBounds({ west: 135, south: 34, east: 135.1, north: 34.05 })!;
    expect(a.lat).toBeCloseTo(34.025, 5);
    expect(a.lng).toBeCloseTo(135.05, 5);
    expect(a.heightM).toBeCloseTo(0.05 * 110_574, 0);
    expect(a.widthM).toBeGreaterThan(8000);
    expect(a.verified).toBe(true);
    const tiny = areaFromBounds({ west: 135, south: 34, east: 135.0001, north: 34.0001 })!;
    expect([tiny.widthM, tiny.heightM]).toEqual([1500, 1500]);
    expect(areaFromBounds(null)).toBeNull();
  });
});

describe("sketch", () => {
  test("north stays up, the box is 0..1 and elevations ride along only when every point has one", () => {
    const s = sketchFromPoints([[135, 34, 10], [135, 34.01, 50]])!;
    expect(s.points[0]![1]).toBeGreaterThan(s.points[1]![1]); // the northern point has the smaller y
    expect(s.elevations).toEqual([10, 50]);
    expect(sketchFromPoints([[135, 34, 10], [135, 34.01]])!.elevations).toBeUndefined();
    expect(sketchFromPoints([[135, 34]])).toBeNull();
  });
  test("at most 40 points", () => {
    const pts = Array.from({ length: 500 }, (_, i) => [135 + i * 1e-4, 34 + Math.sin(i / 20) * 1e-3] as [number, number]);
    expect(sketchFromPoints(pts)!.points.length).toBeLessThanOrEqual(40);
  });
});

describe("route and place view-models", () => {
  test("summary: order, count of published places, unknown prefecture becomes null", () => {
    const s = routeSummaryFromApi(route({ prefecture: "tokyo" }), 2);
    expect(s).toMatchObject({ order: 2, spotCount: 2, prefecture: null, status: "ready", stampedCount: 0 });
    expect(s.sketch?.points).toHaveLength(2);
  });
  test("detail: line and silhouette from the whole line, places mapped, position kept only when sent", () => {
    const d = routeDetailFromApi(
      route({ line: { type: "LineString", coordinates: [[135, 34, 5], [135.01, 34.01, 9]] } }),
      [spot(), spot({ id: "s2", position: null })],
      2,
    );
    expect(d.line).toEqual([{ lat: 34, lng: 135 }, { lat: 34.01, lng: 135.01 }]);
    expect(d.sketch?.elevations).toEqual([5, 9]);
    expect(d.spots.map((s) => s.position)).toEqual([{ lat: 34.3, lng: 135.1, verified: true }, null]);
  });
  test("a place carries its route's names", () => {
    expect(spotDetailFromApi(spot({ statusNoteJa: "崩落" }), { id: "r1", nameJa: "甲山", nameEn: "Koyama" })).toMatchObject({
      routeId: "r1", routeNameJa: "甲山", routeNameEn: "Koyama", statusNoteJa: "崩落",
    });
  });
  test("a course is empty until it has a line, a published place or text", () => {
    expect(isEmptyRoute({ bounds: null, publishedSpotCount: 0, descriptionJa: null })).toBe(true);
    expect(isEmptyRoute({ bounds: null, publishedSpotCount: 1, descriptionJa: null })).toBe(false);
    expect(isEmptyRoute({ bounds: null, publishedSpotCount: 0, descriptionJa: "説明" })).toBe(false);
  });
});

describe("fetching never throws", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  test("an unreachable API gives null, an error body gives null, a good body gives the routes", async () => {
    globalThis.fetch = (async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;
    expect(await fetchPublicRoutes()).toBeNull();
    globalThis.fetch = (async () => new Response(JSON.stringify({ ok: false, error: "internal_error" }), { status: 500 })) as unknown as typeof fetch;
    expect(await fetchPublicRoutes()).toBeNull();
    globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true, routes: [route()] }), { status: 200 })) as unknown as typeof fetch;
    expect((await fetchPublicRoutes())?.[0]?.id).toBe("r1");
  });
});

describe("the blog list follows the API's pages", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  const asPosts = (ids: string[]) => ids.map((id) => ({ id, titleJa: id }));
  const answer = (posts: string[], next: number | null) => new Response(JSON.stringify({ ok: true, posts: asPosts(posts), next }), { status: 200 });

  test("keeps asking from `next` until it is null, with the tag on every request, so older posts and their tags are not lost", async () => {
    const urls: string[] = [];
    globalThis.fetch = (async (url: string) => {
      urls.push(String(url).replace(/^.*\/api\/v1/, ""));
      return urls.length === 1 ? answer(["a", "b"], 2) : urls.length === 2 ? answer(["c"], 3) : answer(["d"], null);
    }) as unknown as typeof fetch;
    expect((await fetchPublicPosts("t1"))?.map((p) => p.id)).toEqual(["a", "b", "c", "d"]);
    expect(urls).toEqual(["/posts?tag=t1", "/posts?tag=t1&offset=2", "/posts?tag=t1&offset=3"]);
  });

  test("one page needs one request; a page that cannot be read ends the list there (the first one failing is still an error)", async () => {
    let calls = 0;
    globalThis.fetch = (async () => (++calls, answer(["a"], null))) as unknown as typeof fetch;
    expect((await fetchPublicPosts())?.length).toBe(1);
    expect(calls).toBe(1);
    globalThis.fetch = (async (url: string) => (String(url).includes("offset") ? new Response("{}", { status: 500 }) : answer(["a"], 1))) as unknown as typeof fetch;
    expect((await fetchPublicPosts())?.map((p) => p.id)).toEqual(["a"]);
    globalThis.fetch = (async () => new Response("{}", { status: 500 })) as unknown as typeof fetch;
    expect(await fetchPublicPosts()).toBeNull();
  });

  test("a runaway `next` stops after a fixed number of pages", async () => {
    let calls = 0;
    globalThis.fetch = (async () => (++calls, answer(["x"], calls * 50))) as unknown as typeof fetch;
    await fetchPublicPosts();
    expect(calls).toBe(20);
  });
});

describe("the visitor's stamps in the view-models", () => {
  const spots = [spot({ id: "s1", sortOrder: 1 }), spot({ id: "s2", sortOrder: 2 }), spot({ id: "s3", sortOrder: 3 })];

  test("a course detail marks the stamped places and counts them; nothing is stamped by default", () => {
    const d = routeDetailFromApi(route(), spots, 2, [], new Set(["s1", "s3", "other-course"]));
    expect(d.spots.map((s) => s.stamped)).toEqual([true, false, true]);
    expect(d.stampedCount).toBe(2);
    const none = routeDetailFromApi(route(), spots, 2);
    expect(none.spots.every((s) => s.stamped === false)).toBe(true);
    expect(none.stampedCount).toBe(0);
  });

  test("a course summary takes its stamped count; a place detail takes its own flag", () => {
    expect(routeSummaryFromApi(route(), 2, 4).stampedCount).toBe(4);
    expect(routeSummaryFromApi(route(), 2).stampedCount).toBe(0);
    const r = { id: "r1", nameJa: "甲山", nameEn: null };
    expect(spotDetailFromApi(spot(), r, true).stamped).toBe(true);
    expect(spotDetailFromApi(spot(), r).stamped).toBe(false);
  });
});

describe("placeItemFromApi", () => {
  const place = { id: "p1", category: "toilet", routeId: "r1", nameJa: "トイレ", nameEn: null, descriptionJa: null, descriptionEn: null, hoursJa: null, hoursEn: null, closedDaysJa: null, closedDaysEn: null, lat: 34.2, lng: 135.1, addressJa: null, addressEn: null, phone: null, website: null, photoUrl: null, status: "open", lastVerified: "2026-10-17" };
  test("carries the course number and the checked position", () => {
    expect(placeItemFromApi(place, 3)).toMatchObject({ category: "toilet", routes: [3], position: { lat: 34.2, lng: 135.1, verified: true }, status: "open" });
    expect(placeItemFromApi(place, null).routes).toEqual([]);
  });
  test("a category or status this app does not know is read as other / unknown", () => {
    expect(placeItemFromApi({ ...place, category: "hot_spring", status: "weird" }, 1)).toMatchObject({ category: "other", status: "unknown" });
  });
});

describe("ralliesFromApi", () => {
  const places = { id: "r-p", kind: "places" as const, nameJa: "経塚", nameEn: "Mounds", sortOrder: 1, courses: [], places: [{ id: "s1", routeId: "c1", nameJa: "一", nameEn: null }, { id: "s2", routeId: "c1", nameJa: "二", nameEn: null }] };
  const courses = { id: "r-c", kind: "course" as const, nameJa: "全部", nameEn: null, sortOrder: 2, places: [], courses: [{ routeId: "c1", nameJa: "道1", nameEn: null, spots: [{ id: "s1", status: "open", nameJa: "一", nameEn: null }, { id: "s2", status: "open", nameJa: "二", nameEn: null }] }, { routeId: "c2", nameJa: "道2", nameEn: null, spots: [] }] };
  test("a rally of places has a slot for each place, stamped from the visitor's stamps", () => {
    const [r] = ralliesFromApi([places], new Set(["s2"]));
    expect(r).toMatchObject({ id: "r-p", kind: "rally", total: 2, stamped: 1 });
    expect(r!.slots.map((s) => [s.number, s.stamped])).toEqual([[1, false], [2, true]]);
  });
  // 2026-12-01, user: 28 sutra mounds; #3 has two places (大福山, 雲山峰) that are one mound, and it needs both stamps.
  test("places that share a slot are one seal, done only when all of them are stamped, leading to the one still to do", () => {
    const mounds = { ...places, places: [
      { id: "m2", routeId: "c1", nameJa: "二・方便品", nameEn: null, slot: 2 },
      { id: "m3a", routeId: "c1", nameJa: "大福山・譬喩品", nameEn: "Daifukusan", slot: 3 },
      { id: "m3b", routeId: "c1", nameJa: "雲山峰・譬喩品", nameEn: "Unzanpou", slot: 3 },
    ] };
    const [half] = ralliesFromApi([mounds], new Set(["m2", "m3a"]));
    expect(half).toMatchObject({ total: 2, stamped: 1 });
    expect(half!.slots.map((s) => [s.id, s.number, s.nameJa, s.nameEn, s.stamped])).toEqual([
      ["m2", 1, "二・方便品", null, true],
      ["m3b", 2, "大福山・譬喩品 / 雲山峰・譬喩品", "Daifukusan / Unzanpou", false],
    ]);
    expect(ralliesFromApi([mounds], new Set(["m2", "m3a", "m3b"]))[0]).toMatchObject({ total: 2, stamped: 2 });
  });
  // 2026-11-18, user: the rally made with a new course of 5 places read "1か所" (it counted the one course).
  test("a rally of courses has a slot for each stamp place of its courses, so a one-course rally of 5 places reads 5か所", () => {
    const [r] = ralliesFromApi([courses], new Set(["s2"]));
    expect(r).toMatchObject({ total: 2, stamped: 1 });
    expect(r!.slots.map((s) => [s.id, s.number, s.nameJa, s.stamped])).toEqual([["s1", 1, "一", false], ["s2", 2, "二", true]]);
  });
  test("a rally's last stamp is the latest among its places (for a rally of courses, among its courses' places); none when nothing is stamped", () => {
    const at = new Map([["s1", "2026-11-01T00:00:00Z"], ["s2", "2026-11-03T00:00:00Z"], ["elsewhere", "2026-11-09T00:00:00Z"]]);
    expect(ralliesFromApi([places, courses], new Set(["s1", "s2"]), at).map((r) => r.lastStampedAt)).toEqual(["2026-11-03T00:00:00Z", "2026-11-03T00:00:00Z"]);
    expect(ralliesFromApi([places], new Set(), new Map())[0]!.lastStampedAt).toBeNull();
  });
  test("the rally stamped in most recently is the one featured, not the mound rally", () => {
    const other = { ...courses, id: "r-t", places: [], courses: [{ routeId: "c9", nameJa: "試し", nameEn: null, spots: [{ id: "t1", status: "open" as const, nameJa: "試し1", nameEn: null }] }] };
    const list = ralliesFromApi([places, other], new Set(["t1"]), new Map([["t1", "2026-11-05T00:00:00Z"]]));
    expect(pickFeatured(list)?.id).toBe("r-t");
    expect(pickFeatured(ralliesFromApi([places, other], new Set(), new Map()))?.id).toBe("r-p"); // nothing stamped: the introduction
  });
  test("an information place offers no stamp and has no slot; a place on two courses of the rally is one slot", () => {
    const shared = { id: "s1", status: "open", nameJa: "一", nameEn: null };
    const r = { ...courses, courses: [
      { routeId: "c1", nameJa: "道1", nameEn: null, spots: [shared, { id: "i1", status: "info", nameJa: "案内", nameEn: null }] },
      { routeId: "c2", nameJa: "道2", nameEn: null, spots: [shared, { id: "s3", status: "closed", nameJa: "三", nameEn: null }] },
    ] };
    expect(ralliesFromApi([r], new Set())[0]!.slots.map((s) => [s.id, s.number])).toEqual([["s1", 1], ["s3", 2]]);
  });
});

// 2026-11-17, user: a sutra mound set to 案内のみ (no stamp) read "Open" on the map, because a waypoint without a stamp
// lost its status on the way to the page and every map filled in "open".
describe("a waypoint without a stamp keeps its status", () => {
  test("案内のみ and its note reach the page", () => {
    const p = routePointFromApi(spot({ stampable: false, status: "info", statusNoteJa: "立ち入りできません。", statusNoteEn: null }));
    expect(p).toMatchObject({ status: "info", statusNoteJa: "立ち入りできません。", statusNoteEn: null });
  });
});
