import { describe, expect, test } from "bun:test";
import { defaultMapSettings, sanitizeMapSettings } from "./map-settings";

describe("map settings", () => {
  test("the defaults: the quiet pale map, hillshade terrain, colour and contrast calmed", () => {
    expect(defaultMapSettings).toEqual({ base: "pale", terrain: "hillshade", terrainOpacity: 0.5, saturation: -0.5, contrast: -0.1, labelScale: 1, iconScale: 1, lineScale: 1, terrain3d: false, shadeShadow: "#5b4636", shadeHighlight: "#fffaf0", shadeDirection: 315 });
  });

  test("each field falls back on its own, and the numbers are kept in range", () => {
    expect(sanitizeMapSettings({ base: "photo", terrain: "purple", terrainOpacity: 5, saturation: -3, contrast: 0.3 })).toEqual({
      base: "photo",
      terrain: "hillshade",
      terrainOpacity: 0.8,
      saturation: -1,
      contrast: 0.3,
      labelScale: 1,
      iconScale: 1,
      lineScale: 1,
      terrain3d: false,
      shadeShadow: "#5b4636",
      shadeHighlight: "#fffaf0",
      shadeDirection: 315,
    });
    expect(sanitizeMapSettings({ terrainOpacity: -1 }).terrainOpacity).toBe(0.2);
    expect(sanitizeMapSettings({ terrainOpacity: "high" }).terrainOpacity).toBe(0.5);
    expect(sanitizeMapSettings({ base: "satellite" }).base).toBe("pale");
  });

  test("the hillshade's colours are #rrggbb only (lower case) and its light a whole degree from 0 to 359", () => {
    const s = sanitizeMapSettings({ shadeShadow: "#AA3311", shadeHighlight: "red", shadeDirection: 400.4 });
    expect([s.shadeShadow, s.shadeHighlight, s.shadeDirection]).toEqual(["#aa3311", "#fffaf0", 359]);
    expect(sanitizeMapSettings({ shadeShadow: "#12345", shadeDirection: "north" })).toMatchObject({ shadeShadow: "#5b4636", shadeDirection: 315 });
    expect(sanitizeMapSettings({ base: "paleShade" }).base).toBe("paleShade");
  });

  test("nothing, or something that is not a setting, gives the defaults", () => {
    expect(sanitizeMapSettings(null)).toEqual(defaultMapSettings);
    expect(sanitizeMapSettings("pale")).toEqual(defaultMapSettings);
  });
});

test("3D is on only when an admin saved true; anything else is off", () => {
  expect(sanitizeMapSettings({ terrain3d: true }).terrain3d).toBe(true);
  expect(sanitizeMapSettings({ terrain3d: "yes" }).terrain3d).toBe(false);
  expect(sanitizeMapSettings({}).terrain3d).toBe(false);
});
