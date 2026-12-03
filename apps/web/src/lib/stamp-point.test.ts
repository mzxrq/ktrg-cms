import { describe, expect, test } from "bun:test";
import { stampAtOf, stampedAtOf, stampElsewhereOf, stampStatusSource } from "./stamp-point";

const from = { id: "w", status: "open" as const };

describe("stampStatusSource: the spot whose status decides the stamp", () => {
  test("a closed place with an open 閉鎖時のスタンプ地点 follows the waypoint (id and status)", () => {
    expect(stampStatusSource({ id: "x", status: "closed", stampFrom: from })).toEqual({ spotId: "w", status: "open" });
  });
  test("a 遥拝 place always follows its waypoint, also a closed one", () => {
    expect(stampStatusSource({ id: "x", status: "open", detached: true, stampFrom: { id: "w", status: "closed" } })).toEqual({ spotId: "w", status: "closed" });
  });
  test("an open on-trail place with a fallback point uses its own status", () => {
    expect(stampStatusSource({ id: "x", status: "open", stampFrom: from })).toEqual({ spotId: "x", status: "open" });
  });
  test("an open 遥拝 place with a position is stamped at itself too, so its own status decides; closed, the waypoint's", () => {
    const pos = { lat: 34, lng: 135 };
    expect(stampStatusSource({ id: "x", status: "open", detached: true, position: pos, stampFrom: { id: "w", status: "closed" } })).toEqual({ spotId: "x", status: "open" });
    expect(stampStatusSource({ id: "x", status: "closed", detached: true, position: pos, stampFrom: from })).toEqual({ spotId: "w", status: "open" });
  });
  test("an info place never follows a waypoint", () => {
    expect(stampStatusSource({ id: "x", status: "info", detached: true, stampFrom: from })).toEqual({ spotId: "x", status: "info" });
  });
  test("no waypoint status known: its own", () => {
    expect(stampStatusSource({ id: "x", status: "closed", stampFrom: { id: "w" } })).toEqual({ spotId: "x", status: "closed" });
  });
});

describe("stampAtOf: where the stamp is pressed, and how far around it counts", () => {
  const own = { position: { lat: 1, lng: 2 }, radiusM: 40 };
  const stampFrom = { position: { lat: 3, lng: 4 }, radiusM: 200 };

  test("a 遥拝 place is stamped at its waypoint, with the waypoint's saved radius", () => {
    expect(stampAtOf({ ...own, detached: true, stampFrom })).toEqual({ lat: 3, lng: 4, radiusM: 200, offOrder: true });
  });
  test("an on-trail place with a closure waypoint keeps its own", () => {
    expect(stampAtOf({ ...own, stampFrom })).toEqual({ lat: 1, lng: 2, radiusM: 40 });
  });
  test("ルート外 with no waypoint keeps its own", () => {
    expect(stampAtOf({ ...own, detached: true })).toEqual({ lat: 1, lng: 2, radiusM: 40 });
  });
  test("no position or no saved radius: nothing", () => {
    expect(stampAtOf({ position: null, radiusM: 40 })).toBeNull();
    expect(stampAtOf({ position: { lat: 1, lng: 2 } })).toBeNull();
  });
});

describe("stampElsewhereOf: the line naming where else the stamp is collected", () => {
  const w = { nameJa: "第4砲台跡", nameEn: "4th Battery", status: "open" as const };
  const pos = { lat: 34, lng: 135 };
  test("an open 遥拝 place with a position: also there", () => {
    expect(stampElsewhereOf({ status: "open", detached: true, position: pos, stampFrom: w })).toEqual({ nameJa: "第4砲台跡", nameEn: "4th Battery", also: true });
  });
  test("a closed 遥拝 place, or one without a position: only there", () => {
    expect(stampElsewhereOf({ status: "closed", detached: true, position: pos, stampFrom: w })?.also).toBe(false);
    expect(stampElsewhereOf({ status: "open", detached: true, position: null, stampFrom: w })?.also).toBe(false);
  });
  test("an on-trail place: only while closed", () => {
    expect(stampElsewhereOf({ status: "open", position: pos, stampFrom: w })).toBeNull();
    expect(stampElsewhereOf({ status: "closed", position: pos, stampFrom: w })?.also).toBe(false);
  });
  test("nothing when the other spot is closed, the place is info, or offers no stamp", () => {
    expect(stampElsewhereOf({ status: "open", detached: true, position: pos, stampFrom: { ...w, status: "closed" } })).toBeNull();
    expect(stampElsewhereOf({ status: "info", detached: true, position: pos, stampFrom: w })).toBeNull();
    expect(stampElsewhereOf({ status: "open", stampable: false, detached: true, position: pos, stampFrom: w })).toBeNull();
  });
});

describe("stampedAtOf: what one press at a waypoint also stamps, as the server links them", () => {
  test("遥拝 places always, on-trail places only while closed, never info", () => {
    const places = [
      { id: "m", detached: true, status: "open" as const, stampFrom: { id: "w" } },
      { id: "t", status: "open" as const, stampFrom: { id: "w" } },
      { id: "c", status: "closed" as const, stampFrom: { id: "w" } },
      { id: "i", detached: true, status: "info" as const, stampFrom: { id: "w" } },
      { id: "x", detached: true, status: "open" as const, stampFrom: { id: "other" } },
    ];
    expect(stampedAtOf("w", places).map((p) => p.id)).toEqual(["m", "c"]);
  });
});
