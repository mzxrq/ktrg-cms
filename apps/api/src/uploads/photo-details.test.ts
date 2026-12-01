import { expect, test } from "bun:test";
import { createMemoryPhotoDetailsStore, mergeDetails, photosOf } from "./photo-details";

const none = { credit: null, sourceUrl: null, nameJa: null, nameEn: null };

test("a form save: the newest non-empty value wins, a blank never erases one", () => {
  const before = { credit: "葛城修験協議会", sourceUrl: "https://example.org/a", nameJa: "大福山", nameEn: null };
  expect(mergeDetails(before, { ...none, credit: "Yamada" })).toEqual({ ...before, credit: "Yamada" });
  expect(mergeDetails(before, none)).toEqual(before);
  expect(mergeDetails(undefined, { ...none, nameEn: "Daifukusan" })).toEqual({ ...none, nameEn: "Daifukusan" });
});

test("a row's photos: its main photo and its list, blanks as null, nothing without an address", () => {
  const photos = photosOf({
    photoUrl: "https://cdn.example/p/a.jpg",
    photoCredit: "  ",
    photoNameJa: "本殿",
    photos: [{ url: "https://cdn.example/p/b.jpg", credit: "Yamada", sourceUrl: null }, { url: " ", credit: "x", sourceUrl: null }],
  });
  expect(photos).toEqual([
    { url: "https://cdn.example/p/a.jpg", credit: null, sourceUrl: null, nameJa: "本殿", nameEn: null },
    { url: "https://cdn.example/p/b.jpg", credit: "Yamada", sourceUrl: null, nameJa: null, nameEn: null },
  ]);
  expect(photosOf({ photoUrl: null })).toEqual([]);
});

test("remembering keeps the later value of a photo listed twice, skips one with no details, and the library's save is exact", async () => {
  const m = createMemoryPhotoDetailsStore();
  m.remember([
    { url: "u1", ...none, credit: "first" },
    { url: "u1", ...none, credit: "second", nameJa: "鳥居" },
    { url: "u2", ...none },
  ]);
  expect(await m.store.read(["u1", "u2"])).toEqual(new Map([["u1", { ...none, credit: "second", nameJa: "鳥居" }]]));
  await m.store.save({ url: "u1", ...none, credit: "fixed" });
  expect((await m.store.read(["u1"])).get("u1")).toEqual({ ...none, credit: "fixed" });
});
