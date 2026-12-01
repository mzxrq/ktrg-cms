// Builds the small versions of the GSI style-editor files behind the vector base maps:
//   map-style/gsi-large-text.source.json -> src/lib/map-style/gsi-large-text.entries.json (「大きい文字」's default adjustments)
//   map-style/gsi-pale-shade.source.json -> src/lib/map-style/gsi-pale-shade.entries.json (「淡色地図+陰影」)
// Run it after saving a new editor file:
//   bun run build:map-style
// For 大きい文字 an admin can also upload a file in 管理 > 地図の見た目; that one is kept in the database and wins over this default.
// src/lib/map-style/gsi-std.json is GSI's published style (gsivectortile-mapbox-gl-js, std.json, commit 19a38c5b); the
// adjustments are laid over it when the style is served (lib/vector-style-response.ts).
import { applyEntries, compactEntries, type StdLayer } from "../src/lib/gsi-large-style";

const std = (await Bun.file(new URL("../src/lib/map-style/gsi-std.json", import.meta.url)).json()) as { layers: StdLayer[] };
for (const name of ["gsi-large-text", "gsi-pale-shade"]) {
  const editor = await Bun.file(new URL(`../map-style/${name}.source.json`, import.meta.url)).json();
  const entries = compactEntries(editor);
  await Bun.write(new URL(`../src/lib/map-style/${name}.entries.json`, import.meta.url), JSON.stringify(entries));
  console.log(name, applyEntries(std, entries).report, `${entries.length} entries`);
}
