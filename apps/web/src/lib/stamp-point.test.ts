import { describe, expect, test } from "bun:test";
import { stampAtOf, stampStatusSource } from "./stamp-point";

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
