import { describe, expect, test } from "bun:test";
import { closedUnstampable, draftFromServer, draftReducer, emptyDraft, infoPatch, initialState, isDirty, placeFromServer, previewRoute, publishBlockers, radiusEditable, type DraftAction, type DraftState } from "./route-draft";
import { draftProblems, placeChanged, planSave, placeBody, keepLaterEdits, restoreHeld, routeBody, videoLinkLooksValid, withLegIds } from "./save-plan";
import type { AdminRoute, AdminSpot } from "./types";
import { estimateWalkMinutes } from "./walk-time";

const run = (state: DraftState, ...actions: DraftAction[]) => actions.reduce(draftReducer, state);
const fresh = () => initialState(emptyDraft());

const serverRoute = (over: Partial<AdminRoute> = {}): AdminRoute => ({
  id: "r1", nameJa: "甲山から孝子越え", nameEn: null, translations: {}, descriptionJa: null, descriptionEn: null, distanceKm: null, elevationGainM: null,
  difficulty: null, nameKana: null, physicalLevel: null, technicalLevel: null, expectedTimeMin: null, prefecture: "wakayama", walkStyle: null, municipalities: [], geometry: null, lineVerified: false, lineSource: null,
  videoUrl: null, videoUrlEn: null, videoSubtitlesEn: false, videoSubtitles: false, historyJa: null, historyEn: null, accessJa: null, accessEn: null, adviceJa: null, adviceEn: null, photoUrl: null, sortOrder: 2, createdAt: "2026-10-19T00:00:00.000Z", updatedAt: "2026-10-19T00:00:00.000Z", ...over,
});
const serverSpot = (id: string, over: Partial<AdminSpot> = {}): AdminSpot => ({
  id, routeId: "r1", nameJa: "虎島の経塚", nameEn: null, translations: {}, descriptionJa: null, descriptionEn: null, historyJa: null, historyEn: null, lat: null, lng: null, positionVerified: false,
  positionSource: null, radiusM: 50, kind: "mound", stampable: true, stopBy: false, photoUrl: null, photos: [], status: "open", statusNoteJa: null, statusNoteEn: null, statusUpdatedAt: null, sortOrder: 1, published: false,
  permissionConfirmed: false, permissionNote: null, createdAt: "2026-10-19T00:00:00.000Z", updatedAt: "2026-10-19T00:00:00.000Z", ...over,
});

describe("legs", () => {
  const withStops = () => run(fresh(), { type: "addPlace", key: "a", lat: 34, lng: 135 }, { type: "addPlace", key: "b", lat: 34.01, lng: 135.01 }, { type: "addPlace", key: "c", lat: 34.02, lng: 135 });
  const legOf = (s: DraftState, from: string, to: string) => s.present.legs.find((l) => l.from === from && l.to === to);

  test("a track drawn before the stops exist is cut as soon as there are two", () => {
    let s = run(fresh(), { type: "line", points: [[135, 34], [135.005, 34.005], [135.01, 34.01]] });
    expect(s.present.legs).toEqual([]);
    expect(s.present.line).toHaveLength(3);
    s = run(s, { type: "addPlace", key: "a", lat: 34, lng: 135 }, { type: "addPlace", key: "b", lat: 34.01, lng: 135.01 });
    expect(s.present.legs.map((l) => [l.from, l.to])).toEqual([["a", "b"]]);
    expect(s.present.line).toHaveLength(3);
  });
  test("a leg replaces only its own pair; the line is the legs joined, a pair without a leg is bridged straight", () => {
    let s = withStops();
    expect(s.present.line).toEqual([]); // no leg yet: no line
    s = run(s, { type: "setLeg", leg: { from: "a", to: "b", points: [[135, 34], [135.002, 34.006], [135.01, 34.01]] } });
    expect(s.present.line).toEqual([[135, 34], [135.002, 34.006], [135.01, 34.01], [135, 34.02]]); // b to c has no leg yet: a straight hop
    s = run(s, { type: "setLeg", leg: { from: "b", to: "c", points: [[135.01, 34.01], [135.008, 34.016], [135, 34.02]] } });
    const before = legOf(s, "a", "b");
    s = run(s, { type: "setLeg", leg: { from: "b", to: "c", points: [[135.01, 34.01], [135, 34.02]] } });
    expect(legOf(s, "a", "b")).toBe(before); // redrawing one leg leaves the other untouched
    expect(s.present.line).toHaveLength(4);
    expect(s.present.distanceKm).toBeGreaterThan(2);
  });
  test("a moved stop pulls the ends of its two legs and cancels the line check; removing it joins them", () => {
    let s = run(withStops(), { type: "setLegs", legs: [{ from: "a", to: "b", points: [[135, 34], [135.005, 34.002], [135.01, 34.01]] }, { from: "b", to: "c", points: [[135.01, 34.01], [135.004, 34.016], [135, 34.02]] }] });
    s = run(s, { type: "text", field: "lineSource", value: "公式" }, { type: "lineVerified", value: true });
    s = run(s, { type: "movePlace", key: "b", lat: 34.012, lng: 135.012 });
    expect(legOf(s, "a", "b")!.points.at(-1)).toEqual([135.012, 34.012]);
    expect(legOf(s, "b", "c")!.points[0]).toEqual([135.012, 34.012]);
    expect(s.present.lineVerified).toBe(false);
    s = run(s, { type: "removePlace", key: "b" });
    expect(s.present.legs.map((l) => [l.from, l.to])).toEqual([["a", "c"]]);
    expect(s.present.line[0]).toEqual([135, 34]);
    expect(s.present.line.at(-1)).toEqual([135, 34.02]);
  });
  test("lines that make themselves: a moved stop marks its self-routing legs to route again, never one kept as drawn or ridden; the editor's routing is undone with the move", () => {
    let s = run(withStops(), {
      type: "setLegs",
      legs: [
        { from: "a", to: "b", points: [[135, 34], [135.005, 34.002], [135.01, 34.01]], auto: true },
        { from: "b", to: "c", points: [[135.01, 34.01], [135.004, 34.016], [135, 34.02]] },
      ],
    });
    s = run(s, { type: "movePlace", key: "b", lat: 34.012, lng: 135.012 });
    expect(legOf(s, "a", "b")!.stale).toBe(true);
    expect(legOf(s, "b", "c")!.stale).toBeUndefined();
    // A ridden leg stays a straight hop between its stops.
    s = run(s, { type: "setLeg", leg: { from: "a", to: "b", points: [[135, 34], [135.012, 34.012]], ride: { mode: "ferry", minutes: 20 } } });
    s = run(s, { type: "movePlace", key: "a", lat: 34.001, lng: 135 });
    expect(legOf(s, "a", "b")).toMatchObject({ points: [[135, 34.001], [135.012, 34.012]] });
    expect(legOf(s, "a", "b")!.stale).toBeUndefined();
    // What the editor routes is folded into the move: one undo takes both back.
    const beforeMove = s.present;
    s = run(s, { type: "movePlace", key: "c", lat: 34.021, lng: 135 });
    s = run(s, { type: "autoLegs", legs: s.present.legs.map((l) => (l.from === "b" ? { ...l, points: [[135.012, 34.012], [135, 34.021]], stale: undefined, auto: true } : l)) });
    expect(run(s, { type: "undo" }).present).toBe(beforeMove);
  });
  test("a GPX track (like every line saved before there was a choice) is kept as drawn: moving a stop never marks it to route again", () => {
    let s = run(withStops(), { type: "line", points: [[135, 34], [135.005, 34.004], [135.01, 34.01], [135.004, 34.016], [135, 34.02]] });
    expect(s.present.legs.length).toBeGreaterThan(0);
    expect(s.present.legs.every((l) => !l.auto)).toBe(true);
    s = run(s, { type: "movePlace", key: "b", lat: 34.012, lng: 135.012 });
    expect(s.present.legs.every((l) => !l.stale)).toBe(true);
  });
  test("an end point added at the start's own position is not a stamp place, and the legs come back to the start", () => {
    let s = withStops(); // a, b, c
    s = run(s, { type: "addPlace", key: "end", lat: 34, lng: 135, kind: "other", patch: { stampable: false, nameJa: "出発点（終点）", positionVerified: true, positionSource: "公式" } });
    const end = s.present.places.find((p) => p.key === "end")!;
    expect([end.stampable, end.lat, end.lng, end.positionVerified, end.positionSource, end.nameJa]).toEqual([false, 34, 135, true, "公式", "出発点（終点）"]);
    s = run(s, { type: "setLeg", leg: { from: "c", to: "end", points: [[135, 34.02], [135, 34]] } });
    expect(s.present.legs.map((l) => [l.from, l.to])).toEqual([["c", "end"]]);
    expect(s.present.line.at(-1)).toEqual([135, 34]);
    // one step to undo
    expect(run(s, { type: "undo" }).present.legs).toEqual([]);
  });
  test("Ctrl+Z takes back the map step and keeps the words typed after it", () => {
    let s = withStops(); // a, b, c
    s = run(s, { type: "movePlace", key: "b", lat: 34.05, lng: 135.05 });
    s = run(s, { type: "text", field: "descriptionJa", value: "あとから書いた説明" }, { type: "place", key: "a", patch: { nameJa: "あとから付けた名前" } });
    const undone = run(s, { type: "undo" }).present;
    expect(undone.places.find((p) => p.key === "b")).not.toMatchObject({ lat: 34.05, lng: 135.05 });
    expect(undone.descriptionJa).toBe("あとから書いた説明");
    expect(undone.places.find((p) => p.key === "a")!.nameJa).toBe("あとから付けた名前");
    // Redo brings the move back, still with the words.
    const redone = run(run(s, { type: "undo" }), { type: "redo" }).present;
    expect(redone.places.find((p) => p.key === "b")).toMatchObject({ lat: 34.05, lng: 135.05, });
    expect(redone.descriptionJa).toBe("あとから書いた説明");
  });
  test("a 位置を確認した tick made after a move does not stay on the position Ctrl+Z brings back", () => {
    let s = withStops();
    const before = s.present.places.find((p) => p.key === "b")!;
    s = run(s, { type: "movePlace", key: "b", lat: 34.05, lng: 135.05 }, { type: "place", key: "b", patch: { positionVerified: true } });
    const back = run(s, { type: "undo" }).present.places.find((p) => p.key === "b")!;
    expect([back.lat, back.positionVerified, back.published]).toEqual([before.lat, before.positionVerified, before.published]);
  });
  test("a course area is part of the draft: saved, loaded again, undone, and drawn in the preview in place of the automatic box", () => {
    const box = { west: 135.0, south: 34.2, east: 135.3, north: 34.4 };
    let s = run(fresh(), { type: "area", value: box });
    expect(routeBody(s.present).area).toEqual(box);
    expect(isDirty(s.present, fresh().present)).toBe(true);
    expect(previewRoute(s.present, 1).area?.lat).toBeCloseTo(34.3, 6); // no line at all, and the box still shows
    expect(draftFromServer(serverRoute({ area: box }), []).area).toEqual(box);
    expect(draftFromServer(serverRoute(), []).area).toBeNull();
    s = run(s, { type: "area", value: null });
    expect(routeBody(s.present).area).toBeNull();
    expect(run(s, { type: "undo" }).present.area).toEqual(box);
  });
  test("a return path (c to b, then b to a) is joined after the route, counts in the distance, is saved with its mark and survives a reload", () => {
    let s = run(withStops(), { type: "setLegs", legs: [{ from: "a", to: "b", points: [[135, 34], [135.01, 34.01]] }, { from: "b", to: "c", points: [[135.01, 34.01], [135, 34.02]] }] });
    const out = s.present.distanceKm!;
    s = run(s, { type: "setLeg", leg: { from: "c", to: "b", points: [[135, 34.02], [135.01, 34.01]], back: true } }, { type: "setLeg", leg: { from: "b", to: "a", points: [[135.01, 34.01], [135, 34]], back: true } });
    expect(s.present.legs.map((l) => [l.from, l.to, !!l.back])).toEqual([["a", "b", false], ["b", "c", false], ["c", "b", true], ["b", "a", true]]);
    expect(s.present.line).toEqual([[135, 34], [135.01, 34.01], [135, 34.02], [135.01, 34.01], [135, 34]]);
    expect(s.present.distanceKm!).toBeGreaterThan(out * 1.9);
    // Saved with the mark; a stop that is removed takes its return legs with it.
    expect(routeBody(s.present).geometry?.legs?.filter((l) => l.back).map((l) => [l.from, l.to])).toEqual([["c", "b"], ["b", "a"]]);
    expect(run(s, { type: "removePlace", key: "a" }).present.legs.filter((l) => l.back).map((l) => [l.from, l.to])).toEqual([["c", "b"]]);
    // Undo takes back the way back in one step per leg.
    expect(run(s, { type: "undo" }).present.legs.filter((l) => l.back)).toHaveLength(1);
  });
  test("a line the stops do not follow stays one loose line, until it is cut on purpose", () => {
    const line: [number, number][] = [[135, 34], [135.005, 34.005], [135.01, 34.01]];
    let s = run(fresh(), { type: "line", points: line });
    // visited in an order the line does not run (the end first)
    s = run(s, { type: "addPlace", key: "x", lat: 34.01, lng: 135.01 }, { type: "addPlace", key: "y", lat: 34, lng: 135 });
    expect(s.present.legs).toEqual([]);
    expect(s.present.line).toHaveLength(3); // the saved line is kept as it was
    s = run(s, { type: "place", key: "x", patch: { nameJa: "名前" } });
    expect(s.present.legs).toEqual([]); // nothing else cuts it
    s = run(s, { type: "splitLine" });
    expect(s.present.legs.map((l) => [l.from, l.to])).toEqual([["x", "y"]]);
  });
  test("heights go back into the legs, and one undo takes back one leg", () => {
    let s = run(withStops(), { type: "setLeg", leg: { from: "a", to: "b", points: [[135, 34], [135.01, 34.01]] } });
    const heights = s.present.line.map((p, i): [number, number, number] => [p[0], p[1], 100 * (i + 1)]);
    s = run(s, { type: "elevations", points: heights });
    expect(s.present.legs[0]!.points.map((p) => p[2])).toEqual([100, 200]);
    s = run(s, { type: "setLeg", leg: { from: "b", to: "c", points: [[135.01, 34.01], [135, 34.02]] } }, { type: "undo" });
    expect(s.present.legs.map((l) => l.to)).toEqual(["b"]);
  });
  test("a saved route cut in one piece is cut at its stops when opened, and saved legs are read back by their ids", () => {
    const spots = [serverSpot("s1", { lat: 34, lng: 135 }), serverSpot("s2", { lat: 34.01, lng: 135.01 })];
    const plain = draftFromServer(serverRoute({ geometry: { type: "LineString", coordinates: [[135, 34], [135.004, 34.004], [135.01, 34.01]] } }), spots);
    expect(plain.legs.map((l) => [l.from, l.to])).toEqual([["s1", "s2"]]);
    const drawn = draftFromServer(serverRoute({ geometry: { type: "LineString", coordinates: [[135, 34], [135.01, 34.01]], legs: [{ from: "s1", to: "s2", coordinates: [[135, 34], [135.003, 34.007], [135.01, 34.01]] }] } }), spots);
    expect(drawn.legs[0]!.points).toHaveLength(3);
    expect(drawn.line).toHaveLength(3); // the line is what the legs make
  });
  test("a leg's ride and guide points survive opening the route and saving it again", () => {
    const spots = [serverSpot("s1", { lat: 34, lng: 135 }), serverSpot("s2", { lat: 34.01, lng: 135.01 })];
    const ride = { mode: "ferry" as const, minutes: 20 };
    const via: [number, number][] = [[135.004, 34.006]];
    const opened = draftFromServer(serverRoute({ geometry: { type: "LineString", coordinates: [[135, 34], [135.01, 34.01]], legs: [{ from: "s1", to: "s2", coordinates: [[135, 34], [135.01, 34.01]], ride, via }] } }), spots);
    expect(opened.legs[0]).toMatchObject({ ride, via });
    const saved = routeBody(opened).geometry as { legs?: { ride?: unknown; via?: unknown }[] } | null;
    expect(saved?.legs?.[0]).toMatchObject({ ride, via });
  });
  test("a hand-drawn leg keeps its anchors and curves through saving and opening again", () => {
    const spots = [serverSpot("s1", { lat: 34, lng: 135 }), serverSpot("s2", { lat: 34.01, lng: 135.01 })];
    const anchors: [number, number][] = [[34.003, 135.006], [34.007, 135.004]];
    const curves = ["auto" as const, { in: [34.006, 135.003] as [number, number], out: [34.008, 135.005] as [number, number] }];
    const opened = draftFromServer(serverRoute({ geometry: { type: "LineString", coordinates: [[135, 34], [135.01, 34.01]], legs: [{ from: "s1", to: "s2", coordinates: [[135, 34], [135.01, 34.01]], anchors, curves }] } }), spots);
    expect(opened.legs[0]).toMatchObject({ anchors, curves });
    const saved = routeBody(opened).geometry as { legs?: unknown[] } | null;
    expect(saved?.legs?.[0]).toMatchObject({ anchors, curves });
  });
});

describe("a line ticked as checked without a source", () => {
  test("is saved as not checked (the server refuses 'checked' with no source), and with a source it stays checked", () => {
    const line = { ...emptyDraft(), nameJa: "甲山", lineVerified: true };
    expect(routeBody({ ...line, lineSource: "" }).lineVerified).toBe(false);
    expect(routeBody({ ...line, lineSource: "  " }).lineVerified).toBe(false);
    expect(routeBody({ ...line, lineSource: "葛城修験 公式サイト" }).lineVerified).toBe(true);
  });
});

describe("ridden legs (a ferry) in the route's totals", () => {
  const stops = () => run(fresh(), { type: "addPlace", key: "a", lat: 34, lng: 135 }, { type: "addPlace", key: "b", lat: 34.01, lng: 135 }, { type: "addPlace", key: "c", lat: 34.03, lng: 135 });
  const walk = { from: "a", to: "b", points: [[135, 34], [135, 34.01]] as [number, number][] };
  const sea = { from: "b", to: "c", points: [[135, 34.01], [135, 34.03]] as [number, number][] };

  test("the distance counts the walked legs only, and the time is the walking estimate plus the typed minutes", () => {
    const s = run(stops(), { type: "setLegs", legs: [walk, { ...sea, ride: { mode: "ferry", minutes: 20 } }] }).present;
    expect(s.distanceKm).toBe(1.11);
    expect(s.expectedTimeMin).toBe(estimateWalkMinutes(1.11, null)! + 20);
  });

  test("without a ridden leg nothing changes: the whole line is walked", () => {
    const s = run(stops(), { type: "setLegs", legs: [walk, sea] }).present;
    expect(s.distanceKm).toBe(3.34);
    expect(s.expectedTimeMin).toBe(estimateWalkMinutes(3.34, null));
  });

  test("marking a leg as ridden afterwards, and walking it again, moves the totals both ways", () => {
    const s0 = run(stops(), { type: "setLegs", legs: [walk, sea] });
    const ridden = run(s0, { type: "setLeg", leg: { ...sea, ride: { mode: "ferry", minutes: 20 } } });
    expect(ridden.present.distanceKm).toBe(1.11);
    expect(run(ridden, { type: "setLeg", leg: sea }).present.distanceKm).toBe(3.34);
  });
});

describe("a save that holds unfinished waypoints back", () => {
  const spots = [serverSpot("s1"), serverSpot("s2"), serverSpot("s3")];

  test("they go back where they were as typed, and the finished ones are the server's", () => {
    // s2 was edited into a half position (held), a blank new row sits between s2 and s3 (held), s1 and s3 are finished.
    const edited = run(
      initialState(draftFromServer(serverRoute(), spots)),
      { type: "place", key: "s1", patch: { nameJa: "一番" } },
      { type: "place", key: "s2", patch: { lat: 34.1 } },
      { type: "addRow", key: "blank" },
    ).present;
    const problems = draftProblems(edited);
    const held = new Set(problems.flatMap((p) => ("key" in p ? [p.key] : [])));
    expect([...held].sort()).toEqual(["blank", "s2"]);

    // what the server holds after saving s1 (new time) and s3 only
    const server = draftFromServer(serverRoute(), [serverSpot("s1", { nameJa: "一番", updatedAt: "2026-10-20T00:00:00.000Z" }), serverSpot("s2"), serverSpot("s3")]);
    const shown = restoreHeld(server, edited, held);
    expect(shown.places.map((p) => [p.key, p.nameJa])).toEqual([["s1", "一番"], ["s2", "虎島の経塚"], ["s3", "虎島の経塚"], ["blank", ""]]);
    expect(shown.places[0]!.updatedAt).toBe("2026-10-20T00:00:00.000Z"); // finished: the server's copy
    expect(shown.places[1]!.lat).toBe(34.1); // held: what was typed stays
    expect(shown.places[3]!.id).toBeNull();
    expect(restoreHeld(server, edited, new Set())).toBe(server);
  });
});

describe("saving an edited published waypoint", () => {
  const spots = [serverSpot("s1", { lat: 34, lng: 135, published: true, positionVerified: true, positionSource: "公式", permissionConfirmed: true }), serverSpot("s2", { lat: 34.01, lng: 135.01 })];
  const saved = () => draftFromServer(serverRoute(), spots);

  test("it comes off the site first, and only when it was edited", () => {
    const s = saved();
    const edited = run(initialState(s), { type: "place", key: "s1", patch: { nameJa: "改名" } }).present;
    expect(planSave(edited, s).map((x) => [x.op, (x as { key?: string }).key])).toEqual([["unpublishSpot", "s1"], ["updateSpot", "s1"]]);
    expect(planSave(s, s)).toEqual([]); // not edited: nothing sent
    // a draft that is edited is not unpublished (it is not published)
    const draftEdit = run(initialState(s), { type: "place", key: "s2", patch: { nameJa: "改名" } }).present;
    expect(planSave(draftEdit, s).map((x) => x.op)).toEqual(["updateSpot"]);
  });
  test("a new route has nothing to take off the site", () => {
    expect(planSave(saved(), null).some((x) => x.op === "unpublishSpot")).toBe(false);
  });
});

describe("saving legs", () => {
  const spots = [serverSpot("s1", { lat: 34, lng: 135 }), serverSpot("s2", { lat: 34.01, lng: 135.01 })];
  const legged = () => draftFromServer(serverRoute({ geometry: { type: "LineString", coordinates: [[135, 34], [135.01, 34.01]], legs: [{ from: "s1", to: "s2", coordinates: [[135, 34], [135.003, 34.007], [135.01, 34.01]] }] } }), spots);

  test("the line is sent with its legs, only when it changed", () => {
    const saved = legged();
    expect(routeBody(saved).geometry?.legs).toHaveLength(1);
    expect(planSave(saved, saved)).toEqual([]);
    const redrawn = run(initialState(saved), { type: "setLeg", leg: { from: "s1", to: "s2", points: [[135, 34], [135.006, 34.003], [135.01, 34.01]] } }).present;
    const [step] = planSave(redrawn, saved);
    expect(step).toMatchObject({ op: "updateRoute" });
    expect((step as { body: { geometry?: { legs?: unknown[] } } }).body.geometry?.legs).toHaveLength(1);
  });
  test("when a waypoint of a leg is new, the line is saved after the waypoints are, and the keys become ids", () => {
    const saved = legged();
    const s = run(initialState(saved), { type: "addPlace", key: "new", lat: 34.02, lng: 135 }, { type: "setLeg", leg: { from: "s2", to: "new", points: [[135.01, 34.01], [135, 34.02]] } });
    const steps = planSave(s.present, saved);
    // the distance and time go first; the line itself waits for the new waypoint's id
    expect(steps.map((x) => x.op)).toEqual(["updateRoute", "createSpot", "updateRoute"]);
    expect("geometry" in (steps[0] as { body: object }).body).toBe(false);
    const last = steps.at(-1) as { body: { geometry?: unknown; lineVerified?: boolean } };
    expect(last.body.geometry).toBeTruthy();
    expect(last.body.lineVerified).toBe(false);
    const ids = new Map<string, string | null>([["s1", "s1"], ["s2", "s2"], ["new", "id-new"]]);
    const sent = withLegIds(last.body as { geometry: ReturnType<typeof routeBody>["geometry"] }, ids).geometry!;
    expect(sent.legs?.map((l) => [l.from, l.to])).toEqual([["s1", "s2"], ["s2", "id-new"]]);
    // a waypoint that has no id yet leaves its legs out instead of sending a key the API does not know
    const early = withLegIds(last.body as { geometry: ReturnType<typeof routeBody>["geometry"] }, new Map([["s1", "s1"], ["s2", "s2"], ["new", null]])).geometry!;
    expect(early.legs?.map((l) => l.to)).toEqual(["s2"]);
  });
  test("a new route is created first and gets its legs once its waypoints exist", () => {
    const s = run(fresh(), { type: "text", field: "nameJa", value: "新しいルート" }, { type: "addPlace", key: "a", lat: 34, lng: 135 }, { type: "addPlace", key: "b", lat: 34.01, lng: 135.01 }, { type: "setLeg", leg: { from: "a", to: "b", points: [[135, 34], [135.01, 34.01]] } });
    expect(planSave(s.present, null).map((x) => x.op)).toEqual(["createRoute", "createSpot", "createSpot", "updateRoute"]);
  });
});

describe("drawing", () => {
  test("a line sets the distance, redrawing cancels the check, and a typed distance is kept", () => {
    let s = run(fresh(), { type: "line", points: [[135, 34], [135, 34.01]] });
    expect(s.present.distanceKm).toBe(1.11);
    s = run(s, { type: "text", field: "lineSource", value: "公式" }, { type: "lineVerified", value: true });
    expect(s.present.lineVerified).toBe(true);
    s = run(s, { type: "line", points: [[135, 34], [135, 34.02]] });
    expect(s.present.lineVerified).toBe(false);
    expect(s.present.distanceKm).toBe(2.22);
    s = run(s, { type: "distance", value: 9.3 }, { type: "line", points: [[135, 34], [135, 34.03]] });
    expect(s.present.distanceKm).toBe(9.3);
  });
  test("emptying a typed distance or climb hands the number back to the line", () => {
    let s = run(fresh(), { type: "line", points: [[135, 34, 100], [135, 34.01, 400]] });
    s = run(s, { type: "distance", value: 9.3 }, { type: "climb", value: 5 });
    expect([s.present.distanceKm, s.present.elevationGainM]).toEqual([9.3, 5]);
    s = run(s, { type: "distance", value: null }, { type: "climb", value: null });
    expect(s.present.distanceKm).toBe(1.11);
    expect(s.present.elevationGainM).toBeGreaterThan(200);
    expect([s.present.distanceManual, s.present.climbManual]).toEqual([false, false]);
    const none = run(fresh(), { type: "distance", value: null });
    expect(none.present.distanceKm).toBeNull();
  });
  test("the climb follows the elevations unless typed", () => {
    const s = run(fresh(), { type: "line", points: [[135, 34, 100], [135, 34.01, 200], [135, 34.02, 300]] });
    expect(s.present.elevationGainM).toBeGreaterThan(150);
    const typed = run(s, { type: "climb", value: 50 }, { type: "line", points: [[135, 34, 100], [135, 34.01, 400]] });
    expect(typed.present.elevationGainM).toBe(50);
  });
  test("undo and redo restore the line and the places, and a new action clears redo", () => {
    let s = run(fresh(), { type: "line", points: [[135, 34], [135, 34.01]] }, { type: "addPlace", key: "a", lat: 34, lng: 135 });
    expect(s.present.places).toHaveLength(1);
    s = run(s, { type: "undo" });
    expect(s.present.places).toHaveLength(0);
    expect(s.present.line).toHaveLength(2);
    s = run(s, { type: "undo" });
    expect(s.present.line).toHaveLength(0);
    s = run(s, { type: "redo" });
    expect(s.present.line).toHaveLength(2);
    s = run(s, { type: "addPlace", key: "b", lat: 34, lng: 135 });
    expect(s.future).toHaveLength(0);
    expect(run(fresh(), { type: "undo" }).present).toEqual(emptyDraft());
  });
  test("elevations from the map tiles fill in without an undo step, and are dropped if the line has moved on", () => {
    let s = run(fresh(), { type: "line", points: [[135, 34], [135, 34.01], [135, 34.02]] });
    const before = s.past.length;
    s = run(s, { type: "elevations", points: [[135, 34, 100], [135, 34.01, 200], [135, 34.02, 300]] });
    expect(s.past).toHaveLength(before);
    expect(s.present.line.map((p) => p[2])).toEqual([100, 200, 300]);
    expect(s.present.elevationGainM).toBeGreaterThan(150);
    const moved = run(s, { type: "line", points: [[135, 34], [135, 34.5]] });
    expect(run(moved, { type: "elevations", points: [[135, 34, 1], [135, 34.01, 2], [135, 34.02, 3]] })).toBe(moved);
  });
  test("typing is not an undo step", () => {
    const s = run(fresh(), { type: "text", field: "nameJa", value: "甲山" });
    expect(s.past).toHaveLength(0);
  });
  test("history is capped at 100 steps", () => {
    let s = fresh();
    for (let i = 0; i < 150; i++) s = run(s, { type: "addPlace", key: `k${i}`, lat: 34, lng: 135 });
    expect(s.past).toHaveLength(100);
  });
});

describe("places", () => {
  test("moving a place cancels the check on its position; moving it through the panel too", () => {
    let s = run(fresh(), { type: "addPlace", key: "a", lat: 34, lng: 135 });
    s = run(s, { type: "place", key: "a", patch: { positionVerified: true, positionSource: "公式" } });
    expect(s.present.places[0]!.positionVerified).toBe(true);
    s = run(s, { type: "movePlace", key: "a", lat: 34.001, lng: 135 });
    expect(s.present.places[0]!.positionVerified).toBe(false);
    s = run(s, { type: "place", key: "a", patch: { positionVerified: true } }, { type: "place", key: "a", patch: { lat: 34.5 } });
    expect(s.present.places[0]!.positionVerified).toBe(false);
  });
  test("reorder needs exactly the same places", () => {
    let s = run(fresh(), { type: "addPlace", key: "a", lat: 1, lng: 1 }, { type: "addPlace", key: "b", lat: 1, lng: 1 });
    s = run(s, { type: "reorderPlaces", keys: ["b", "a"] });
    expect(s.present.places.map((p) => p.key)).toEqual(["b", "a"]);
    const same = run(s, { type: "reorderPlaces", keys: ["b"] });
    expect(same).toBe(s);
  });
  test("a reorder keeps the line it cannot use until the places go back; saving or another edit lets it go", () => {
    const placed = run(fresh(), { type: "addPlace", key: "a", lat: 34, lng: 135 }, { type: "addPlace", key: "b", lat: 34.01, lng: 135 }, { type: "addPlace", key: "c", lat: 34.02, lng: 135 }, { type: "line", points: [[135, 34], [135, 34.01], [135, 34.02]] });
    const legs = placed.present.legs;
    expect(legs.map((l) => `${l.from}${l.to}`)).toEqual(["ab", "bc"]);
    const swapped = run(placed, { type: "reorderPlaces", keys: ["a", "c", "b"] });
    expect(swapped.present.legs).toEqual([]);
    expect(isDirty(swapped.present, placed.present)).toBe(true);
    const back = run(swapped, { type: "reorderPlaces", keys: ["a", "b", "c"] });
    expect(back.present.legs).toEqual(legs);
    expect(back.present.spareLegs).toBeUndefined();
    expect(isDirty(back.present, placed.present)).toBe(false);
    const typed = run(swapped, { type: "text", field: "nameJa", value: "x" }, { type: "reorderPlaces", keys: ["a", "b", "c"] });
    expect(typed.present.legs).toEqual([]);
    const saved = run(swapped, { type: "savedRoute", id: "r1", updatedAt: "2026-11-20T00:00:00Z" });
    expect(saved.present.spareLegs).toBeUndefined();
  });
  test("a place added after another goes right behind it; an unknown one goes last", () => {
    let s = run(fresh(), { type: "addPlace", key: "a", lat: 1, lng: 1 }, { type: "addPlace", key: "b", lat: 1, lng: 1 });
    s = run(s, { type: "addPlace", key: "m", lat: 1, lng: 1, after: "a" });
    expect(s.present.places.map((p) => p.key)).toEqual(["a", "m", "b"]);
    s = run(s, { type: "addPlace", key: "z", lat: 1, lng: 1, after: "nope" });
    expect(s.present.places.map((p) => p.key)).toEqual(["a", "m", "b", "z"]);
  });
  test("the next default name counts the places", () => {
    const s = run(fresh(), { type: "addPlace", key: "a", lat: 1, lng: 1 }, { type: "addPlace", key: "b", lat: 1, lng: 1 });
    expect(s.present.places.map((p) => p.nameJa)).toEqual(["経由地1", "経由地2"]);
  });
  test("a new waypoint's stamp switch follows its kind: on for a temple or 'other', off for a toilet", () => {
    const s = run(fresh(), { type: "addPlace", key: "a", lat: 1, lng: 1 }, { type: "addPlace", key: "b", lat: 1, lng: 1, kind: "toilet" }, { type: "addPlace", key: "c", lat: 1, lng: 1, kind: "temple" });
    expect(s.present.places.map((p) => [p.kind, p.stampable])).toEqual([["other", true], ["toilet", false], ["temple", true]]);
    expect(s.present.places[1]!.nameJa).toBe("");
  });
});

describe("publish blockers", () => {
  const p = (over = {}) => ({ ...placeFromServer(serverSpot("s1")), ...over });
  test("an info-only place needs a checked position and its note, not the site's permission", () => {
    const base = { lat: 34, lng: 135, positionVerified: true, positionSource: "公式", status: "info" as const };
    expect(publishBlockers(p(base))).toEqual(["note_required"]);
    expect(publishBlockers(p({ ...base, statusNoteJa: "  " }))).toEqual(["note_required"]);
    expect(publishBlockers(p({ ...base, statusNoteJa: "現在、立ち入りできません。" }))).toEqual([]);
    expect(publishBlockers(p({ lat: 34, lng: 135, status: "info", statusNoteJa: "x" }))).toEqual(["position_not_verified"]);
  });
  test("turning 案内のみ on sets the status and fills the note once; turning it off keeps what was written", () => {
    const on = infoPatch(true, p());
    expect(on).toMatchObject({ status: "info" });
    expect(on.statusNoteJa).toContain("立ち入り");
    expect(on.statusNoteEn).not.toBe("");
    expect(infoPatch(true, p({ statusNoteJa: "私の文", statusNoteEn: "my text" }))).toEqual({ status: "info", statusNoteJa: "私の文", statusNoteEn: "my text" });
    expect(infoPatch(false, p({ status: "info", statusNoteJa: "私の文" }))).toEqual({ status: "open" });
  });
  test("in the order the API checks them", () => {
    expect(publishBlockers(p())).toEqual(["no_coordinates", "permission_required"]);
    expect(publishBlockers(p({ lat: 34, lng: 135 }))).toEqual(["position_not_verified", "permission_required"]);
    expect(publishBlockers(p({ lat: 34, lng: 135, positionVerified: true }))).toEqual(["position_not_verified", "permission_required"]); // no source named
    expect(publishBlockers(p({ lat: 34, lng: 135, positionVerified: true, positionSource: "公式", permissionConfirmed: true }))).toEqual([]);
  });
  test("an unsaved place, or one with unsaved changes, must be saved first", () => {
    expect(publishBlockers(p({ id: null }))).toContain("unsaved");
    expect(publishBlockers(p({ lat: 34, lng: 135, positionVerified: true, positionSource: "公式", permissionConfirmed: true }), true)).toEqual(["unsaved"]);
  });
});

describe("dirty and loading", () => {
  test("a freshly loaded draft is clean, an edit makes it dirty", () => {
    const d = draftFromServer(serverRoute(), [serverSpot("s1")]);
    expect(isDirty(d, d)).toBe(false);
    expect(isDirty(draftReducer(initialState(d), { type: "text", field: "nameEn", value: "x" }).present, d)).toBe(true);
  });
  test("a saved distance that is not the line's length counts as typed by hand", () => {
    const line = { type: "LineString" as const, coordinates: [[135, 34], [135, 34.01]] as [number, number][] };
    expect(draftFromServer(serverRoute({ geometry: line, distanceKm: 1.11 }), []).distanceManual).toBe(false);
    expect(draftFromServer(serverRoute({ geometry: line, distanceKm: 9.3 }), []).distanceManual).toBe(true);
    expect(draftFromServer(serverRoute({ distanceKm: 9.3 }), []).distanceManual).toBe(true);
  });
});

describe("preview", () => {
  test("shows drafts (an admin is looking) with their position unverified, and falls back to Japanese", () => {
    let s = run(fresh(), { type: "text", field: "nameJa", value: "甲山" }, { type: "line", points: [[135, 34], [135.1, 34.05]] });
    s = run(s, { type: "addPlace", key: "a", lat: 34.01, lng: 135.01 });
    const v = previewRoute(s.present, 2);
    expect(v).toMatchObject({ nameJa: "甲山", nameEn: null, order: 2, status: "soon", spotCount: 1 });
    expect(v.spots[0]!.position).toEqual({ lat: 34.01, lng: 135.01, verified: false });
    expect(v.line).toHaveLength(2);
    expect(v.area).not.toBeNull();
    expect(v.sketch).not.toBeNull();
    expect(previewRoute(emptyDraft(), 1).line).toBeNull();
  });
});

describe("save plan", () => {
  const savedDraft = () =>
    draftFromServer(serverRoute({ geometry: { type: "LineString", coordinates: [[135, 34], [135, 34.01]] }, distanceKm: 1.11 }), [serverSpot("s1"), serverSpot("s2", { nameJa: "二つ目" })]);

  test("nothing changed: nothing to send", () => {
    expect(planSave(savedDraft(), savedDraft())).toEqual([]);
  });
  test("a new route creates the route, then its places, and no separate order step", () => {
    let s = run(fresh(), { type: "text", field: "nameJa", value: "新しいルート" }, { type: "addPlace", key: "a", lat: 34, lng: 135 }, { type: "addPlace", key: "b", lat: 34.1, lng: 135 });
    const steps = planSave(s.present, null);
    expect(steps.map((x) => x.op)).toEqual(["createRoute", "createSpot", "createSpot"]);
    s = run(s, { type: "reorderPlaces", keys: ["b", "a"] });
    // New places are created in the draft's own order, so the server ends up in that order without an extra step.
    const reordered = planSave(s.present, null);
    expect(reordered.map((x) => x.op)).toEqual(["createRoute", "createSpot", "createSpot"]);
    expect(reordered.filter((x) => x.op === "createSpot").map((x) => (x as { key: string }).key)).toEqual(["b", "a"]);
  });
  test("only the changed fields go; the line never goes without its check", () => {
    const saved = savedDraft();
    const edited = run(initialState(saved), { type: "text", field: "nameEn", value: "Koyama" }).present;
    expect(planSave(edited, saved)).toEqual([{ op: "updateRoute", body: { nameEn: "Koyama" } }]);
    const redrawn = run(initialState(saved), { type: "line", points: [[135, 34], [135, 34.02]] }).present;
    const step = planSave(redrawn, saved)[0]!;
    expect(step.op).toBe("updateRoute");
    expect((step as { body: object }).body).toMatchObject({ lineVerified: false, lineSource: null, distanceKm: 2.22 });
  });
  test("a moved place sends both numbers and says what its check is; a renamed one sends only the name", () => {
    const saved = savedDraft();
    const moved = run(initialState(saved), { type: "movePlace", key: "s1", lat: 34.2, lng: 135.3 }).present;
    expect(planSave(moved, saved)).toEqual([{ op: "updateSpot", key: "s1", id: "s1", body: { lat: 34.2, lng: 135.3, positionVerified: false, positionSource: null } }]);
    const renamed = run(initialState(saved), { type: "place", key: "s2", patch: { nameJa: "改名" } }).present;
    expect(planSave(renamed, saved)).toEqual([{ op: "updateSpot", key: "s2", id: "s2", body: { nameJa: "改名" } }]);
  });
  test("editing a published place turns it back into a draft; a draft stays one", () => {
    const saved = { ...savedDraft(), places: savedDraft().places.map((p, i) => ({ ...p, published: i === 0 })) };
    const [first, second] = saved.places.map((p) => p.key);
    expect(run(initialState(saved), { type: "place", key: first!, patch: { nameJa: "改名" } }).present.places[0]!.published).toBe(false);
    expect(run(initialState(saved), { type: "movePlace", key: first!, lat: 34.2, lng: 135.3 }).present.places[0]!.published).toBe(false);
    // the publish switch itself and other places are not edits
    expect(run(initialState(saved), { type: "place", key: first!, patch: { published: true } }).present.places[0]!.published).toBe(true);
    expect(run(initialState(saved), { type: "place", key: second!, patch: { nameJa: "改名" } }).present.places[0]!.published).toBe(true);
  });
  test("deleted places go first; reordering is one step at the end", () => {
    const saved = savedDraft();
    const removed = run(initialState(saved), { type: "removePlace", key: "s1" }).present;
    expect(planSave(removed, saved)).toEqual([{ op: "deleteSpot", key: "s1", id: "s1" }]);
    const swapped = run(initialState(saved), { type: "reorderPlaces", keys: ["s2", "s1"] }).present;
    expect(planSave(swapped, saved)).toEqual([{ op: "orderSpots", keys: ["s2", "s1"] }]);
  });
  test("empty text is sent as null, never as an empty string", () => {
    const b = routeBody({ ...emptyDraft(), nameJa: " 甲山 " });
    expect(b).toMatchObject({ nameJa: "甲山", nameEn: null, descriptionJa: null, videoUrl: null, geometry: null });
    expect(placeBody(placeFromServer(serverSpot("s1")))).toMatchObject({ nameEn: null, positionSource: null });
  });
});

describe("unsaved places", () => {
  test("a place is unsaved when it is new or differs from its saved copy", () => {
    const saved = placeFromServer(serverSpot("s1"));
    expect(placeChanged(saved, saved)).toBe(false);
    expect(placeChanged({ ...saved, nameJa: "改名" }, saved)).toBe(true);
    expect(placeChanged({ ...saved, id: null }, saved)).toBe(true);
    expect(placeChanged(saved, undefined)).toBe(true);
    // a change in the published flag alone comes from the server, not from typing: not an unsaved edit
    expect(placeChanged({ ...saved, published: true }, saved)).toBe(false);
  });
});

describe("checks before saving", () => {
  test("a route with no city or town is a problem; one city fixes it", () => {
    const none = run(fresh(), { type: "text", field: "nameJa", value: "甲山" });
    expect(draftProblems(none.present)).toEqual([{ kind: "route_municipalities" }]);
    const one = run(none, { type: "municipalities", value: ["和歌山市"] });
    expect(draftProblems(one.present)).toEqual([]);
  });
  test("a blank route or place name, and a video link that is not YouTube", () => {
    let s = run(fresh(), { type: "addPlace", key: "a", lat: 1, lng: 1 }, { type: "place", key: "a", patch: { nameJa: "  " } });
    expect(draftProblems(s.present)).toEqual([{ kind: "route_name" }, { kind: "route_municipalities" }, { kind: "place_name", key: "a" }]);
    s = run(s, { type: "text", field: "videoUrl", value: "https://example.com/x" });
    expect(draftProblems(s.present).map((p) => p.kind)).toContain("video_link");
    s = run(s, { type: "text", field: "videoUrl", value: "https://vimeo.com/123456789" });
    expect(draftProblems(s.present).map((p) => p.kind)).toContain("video_link");
  });
  test("a position with only one of its two numbers is a problem the person must fix", () => {
    let s = run(fresh(), { type: "text", field: "nameJa", value: "甲山" }, { type: "municipalities", value: ["和歌山市"] }, { type: "addPlace", key: "a", lat: 34, lng: 135 });
    s = run(s, { type: "place", key: "a", patch: { lng: null } });
    expect(draftProblems(s.present)).toEqual([{ kind: "place_position", key: "a" }]);
  });
  test("video links", () => {
    expect(videoLinkLooksValid("")).toBe(true);
    expect(videoLinkLooksValid("https://youtu.be/dQw4w9WgXcQ")).toBe(true);
    expect(videoLinkLooksValid("http://youtu.be/dQw4w9WgXcQ")).toBe(false);
    expect(videoLinkLooksValid("not a url")).toBe(false);
  });
});

describe("the places table", () => {
  test("each new row is an unnamed waypoint with the stamp switch on and no position (the name is required before saving); a new route saves the route, then every row", () => {
    const s = run(fresh(), { type: "text", field: "nameJa", value: "新しいルート" }, { type: "addRow", key: "a" }, { type: "addRow", key: "b" });
    expect(s.present.places.map((p) => [p.key, p.kind, p.stampable, p.nameJa, p.lat, p.lng])).toEqual([
      ["a", "other", true, "", null, null],
      ["b", "other", true, "", null, null],
    ]);
    expect(draftProblems(s.present).filter((p) => p.kind === "place_name")).toHaveLength(2);
    const typed = run(s, { type: "place", key: "a", patch: { nameJa: "一" } }, { type: "place", key: "b", patch: { nameJa: "虎島の経塚", lat: 34.27, lng: 135.0 } });
    expect(planSave(typed.present, null).map((step) => step.op)).toEqual(["createRoute", "createSpot", "createSpot"]);
    expect(typed.present.places[1]).toMatchObject({ nameJa: "虎島の経塚", lat: 34.27, positionVerified: false });
  });
});

describe("how the route is walked", () => {
  test("the editor sets it, it goes to the API and to the preview, and it comes back from the server", () => {
    const edited = run(fresh(), { type: "walkStyle", value: "out_and_back" });
    expect(edited.present.walkStyle).toBe("out_and_back");
    expect(routeBody(edited.present).walkStyle).toBe("out_and_back");
    expect(previewRoute(edited.present, 1).walkStyle).toBe("out_and_back");
    expect(draftFromServer(serverRoute({ walkStyle: "loop" }), []).walkStyle).toBe("loop");
  });
});

describe("the cities of a route", () => {
  test("the prefecture follows the first listed city or town; names typed in and an empty list leave it as it was", () => {
    expect(run(fresh(), { type: "municipalities", value: ["御所市"] }).present.prefecture).toBe("nara");
    expect(run(fresh(), { type: "municipalities", value: ["岬町", "堺市"] }).present.prefecture).toBe("osaka");
    const inWakayama = initialState({ ...emptyDraft(), prefecture: "wakayama" });
    expect(run(inWakayama, { type: "municipalities", value: ["架空町"] }).present.prefecture).toBe("wakayama");
    expect(run(inWakayama, { type: "municipalities", value: [] }).present.prefecture).toBe("wakayama");
    expect(run(fresh(), { type: "municipalities", value: ["架空町"] }).present.prefecture).toBeNull();
    expect(run(inWakayama, { type: "municipalities", value: ["岬町"] }).present.prefecture).toBe("osaka");
  });
  test("the editor sets the list in walking order, it goes to the API and to the preview, and it comes back from the server", () => {
    const edited = run(fresh(), { type: "municipalities", value: ["和歌山市", "岬町"] });
    expect(edited.present.municipalities).toEqual(["和歌山市", "岬町"]);
    expect(routeBody(edited.present).municipalities).toEqual(["和歌山市", "岬町"]);
    expect(previewRoute(edited.present, 1).municipalities).toEqual(["和歌山市", "岬町"]);
    expect(draftFromServer(serverRoute({ municipalities: ["御所市"] }), []).municipalities).toEqual(["御所市"]);
    expect(fresh().present.municipalities).toEqual([]);
  });
});

describe("what is on the screen when a save finishes", () => {
  test("a change made while the save was running is kept on top of what the server holds, and the draft stays unsaved", () => {
    const atStart = draftFromServer(serverRoute({ videoUrl: "https://x.test/videos/a.mp4", videoSubtitles: true }), []);
    const fromServer = { ...atStart, updatedAt: "2026-10-28T02:00:00.000Z" };
    // While the save ran, a new video finished uploading and its subtitles were added.
    const now = { ...atStart, videoUrl: "https://x.test/videos/b.mp4", videoSubtitles: true, nameEn: "While saving" };
    const merged = keepLaterEdits(fromServer, atStart, now);
    expect(merged).toMatchObject({ videoUrl: "https://x.test/videos/b.mp4", nameEn: "While saving", updatedAt: "2026-10-28T02:00:00.000Z" });
    expect(isDirty(merged, fromServer)).toBe(true);
    // Nothing changed meanwhile: exactly what the server holds.
    expect(keepLaterEdits(fromServer, atStart, atStart)).toEqual(fromServer);
  });
  test("undo after one waypoint was saved keeps the id the server gave it, so it is not made twice", () => {
    let s = initialState({ ...emptyDraft(), id: "r", updatedAt: "r1" });
    s = draftReducer(s, { type: "addPlace", key: "a", lat: 34.4, lng: 135.5 });
    s = draftReducer(s, { type: "movePlace", key: "a", lat: 34.41, lng: 135.51 });
    s = draftReducer(s, { type: "savedPlace", key: "a", place: { ...s.present.places[0]!, id: "spot-a", updatedAt: "t2" } });
    s = draftReducer(s, { type: "undo" });
    expect(s.present.places[0]).toMatchObject({ id: "spot-a", updatedAt: "t2", lat: 34.4, lng: 135.5 });
    s = draftReducer(s, { type: "redo" });
    expect(s.present.places[0]).toMatchObject({ id: "spot-a", lat: 34.41 });
  });
});

describe("the course photo's middle", () => {
  test("read as a pair, sent as a pair when only one number moved, and cleared by a new photo", () => {
    const saved = draftFromServer(serverRoute({ photoUrl: "https://example.com/a.jpg", photoFocusX: 40, photoFocusY: 60 }), []);
    expect(saved.photoFocus).toEqual({ x: 40, y: 60 });
    expect(draftFromServer(serverRoute(), []).photoFocus).toBeNull();

    let s = run(initialState(saved), { type: "photoFocus", value: { x: 70, y: 60 } });
    const step = planSave(s.present, saved).find((x) => x.op === "updateRoute") as { body: Record<string, unknown> } | undefined;
    expect(step?.body).toMatchObject({ photoFocusX: 70, photoFocusY: 60 }); // y did not change but goes with x

    s = run(s, { type: "text", field: "photoUrl", value: "https://example.com/b.jpg" });
    expect(s.present.photoFocus).toBeNull();
    expect(routeBody(s.present)).toMatchObject({ photoFocusX: null, photoFocusY: null });
  });
});

describe("closed waypoints", () => {
  const base = { stampable: true, status: "open" as const, stampSpotId: null };

  test("the radius is edited only while the place can be stamped and is not closed", () => {
    expect(radiusEditable({ stampable: true, status: "open" })).toBe(true);
    expect(radiusEditable({ stampable: true, status: "caution" })).toBe(true);
    expect(radiusEditable({ stampable: true, status: "closed" })).toBe(false);
    expect(radiusEditable({ stampable: true, status: "info" })).toBe(false);
    expect(radiusEditable({ stampable: false, status: "open" })).toBe(false);
  });

  test("a closed stamp place with no stamp point is flagged; with one, or not a stamp place, it is not", () => {
    expect(closedUnstampable({ ...base, status: "closed" })).toBe(true);
    expect(closedUnstampable({ ...base, status: "closed", stampSpotId: "some-id" })).toBe(false);
    expect(closedUnstampable({ ...base, status: "closed", stampable: false })).toBe(false);
    expect(closedUnstampable(base)).toBe(false);
    expect(closedUnstampable({ ...base, status: "info" })).toBe(false);
  });
});
