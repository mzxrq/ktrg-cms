import { expect, test } from "bun:test";
import type { RouteDetail } from "./content";
import { courseAhead, courseToContinue } from "./home-next";

// Four stops 0.01 degrees of latitude (1.1 km) apart on a straight line; the third is closed.
const at = (lat: number) => ({ lat, lng: 135, verified: true });
const course = (stamped: string[]) =>
  ({
    walkStyle: null,
    points: [],
    line: [34, 34.01, 34.02, 34.03].map(at),
    spots: ["a", "b", "c", "d"].map((id, i) => ({ id, nameJa: id, nameEn: null, sortOrder: i, status: id === "c" ? "closed" : "open", stamped: stamped.includes(id), position: at(34 + i / 100) })),
  }) as unknown as RouteDetail;

test("a course not begun has its start and no next place", () => {
  const { start, next, slots } = courseAhead(course([]));
  expect(start?.type === "stamp" && start.spot.id).toBe("a");
  expect(next).toBeNull();
  expect(slots.map((s) => s.number)).toEqual([1, 2, 3, 4]);
});

test("under way, the next place is the first without a stamp in course order, with the walk from the stop before it", () => {
  const { next } = courseAhead(course(["a"]));
  expect(next?.spot.id).toBe("b");
  expect(next?.walk?.km).toBeCloseTo(1.11, 1);
});

test("a closed place is passed over, and a finished course has no next place", () => {
  expect(courseAhead(course(["a", "b"])).next?.spot.id).toBe("d");
  expect(courseAhead(course(["a", "b", "d"])).next).toBeNull();
});

test("the course to go on with: one under way first, then the first with a stamp left; one with only a closed place left is done", () => {
  const c = (id: string, order: number, stamped: string[]) => ({ ...course(stamped), id, order });
  expect(courseToContinue([c("2", 2, ["a"]), c("1", 1, [])])?.id).toBe("2");
  expect(courseToContinue([c("2", 2, ["a", "b", "d"]), c("1", 1, [])])?.id).toBe("1");
  expect(courseToContinue([c("2", 2, ["a", "b", "d"])])).toBeUndefined();
});
