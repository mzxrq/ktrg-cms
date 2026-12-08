import { describe, expect, test } from "bun:test";
import { HELP_SHEET, PLACE_COLUMNS, PLACE_SHEET, readPlaceRows, readRouteRows, ROUTE_COLUMNS, ROUTE_SHEET } from "./sheet";
import { readSheets, readWorkbook, templateBlob, writeWorkbook } from "./sheet-file";

const fileOf = (bytes: BlobPart) => new File([bytes], "x.xlsx");

describe("the template", () => {
  test("has the two sheets with every heading, a how-to sheet, and no data rows", async () => {
    const bytes = await (await templateBlob()).arrayBuffer();
    const sheets = await readWorkbook(bytes);
    expect(sheets!.map((s) => s.name)).toEqual([ROUTE_SHEET, PLACE_SHEET, HELP_SHEET]);

    const rowValues = (sheetName: string) =>
      [...(sheets!.find((s) => s.name === sheetName)!.rows.find((r) => r.line === 1)!.cells.values())];

    expect(rowValues(ROUTE_SHEET)).toEqual(ROUTE_COLUMNS.map((c) => c.header));
    expect(rowValues(PLACE_SHEET)).toEqual(PLACE_COLUMNS.map((c) => c.header));

    const read = await readSheets(fileOf(bytes));
    expect(readRouteRows(read!.routes).rows).toEqual([]);
  });
});

describe("readSheets", () => {
  test("reads a filled-in sheet back, numbers and all", async () => {
    const bytes = await writeWorkbook([
      {
        name: ROUTE_SHEET,
        rows: [
          ROUTE_COLUMNS.map((c) => c.header),
          [1, "友ヶ島", "Tomogashima", "和歌山県", "和歌山市", 12.5, 300, "ふつう", 180, "", "", "", "", "", "", "", "", "", "a.jpg"],
        ],
      },
      {
        name: PLACE_SHEET,
        rows: [
          PLACE_COLUMNS.map((c) => c.header),
          [1, 1, "虎島", "", "経塚", "はい", "", "", 34.28, 135.02, "公式サイト", ""],
        ],
      },
    ]);
    const read = await readSheets(fileOf(bytes));
    expect(readRouteRows(read!.routes).rows[0]).toMatchObject({
      number: 1,
      photo: "a.jpg",
      changes: { nameJa: "友ヶ島", nameEn: "Tomogashima", prefecture: "wakayama", distanceKm: 12.5, elevationGainM: 300, expectedTimeMin: 180 },
    });
    expect(readPlaceRows(read!.places).rows[0]!.changes).toEqual({
      nameJa: "虎島",
      kind: "mound",
      stampable: true,
      lat: 34.28,
      lng: 135.02,
      positionSource: "公式サイト",
    });
  });

  test("a file that is not made from the template is refused", async () => {
    const bytes = await writeWorkbook([{ name: "Sheet1", rows: [["a"]] }]);
    expect(await readSheets(fileOf(bytes))).toBeNull();
    expect(await readSheets(fileOf("not a zip"))).toBeNull();
  });
});