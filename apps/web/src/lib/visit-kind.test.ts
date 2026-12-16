import { expect, test } from "bun:test";
import { visitKind } from "./visit-kind";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

test("the whole first visit is new, and only its first page is the entry", () => {
  const local = memory();
  const session = memory();
  expect(visitKind(() => local, () => session)).toEqual({ visitor: "new", entry: true });
  expect(visitKind(() => local, () => session)).toEqual({ visitor: "new", entry: false });
});

test("coming back in a new session is a repeat", () => {
  const local = memory();
  const first = memory();
  visitKind(() => local, () => first);
  const later = memory();
  expect(visitKind(() => local, () => later)).toEqual({ visitor: "repeat", entry: true });
  expect(visitKind(() => local, () => later)).toEqual({ visitor: "repeat", entry: false });
});

test("a browser that refuses storage says nothing", () => {
  const blocked = () => {
    throw new Error("SecurityError");
  };
  expect(visitKind(blocked, blocked)).toEqual({});
});
