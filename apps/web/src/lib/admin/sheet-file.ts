import {
  HELP_SHEET,
  KIND_NAMES,
  PLACE_COLUMNS,
  PLACE_SHEET,
  PREFECTURE_NAMES,
  ROUTE_COLUMNS,
  ROUTE_SHEET,
  type SheetRow,
} from "./sheet";

// Reading and writing the import's .xlsx file (browser only). fflate and fast-xml-parser are loaded when a button is
// pressed, so they are not part of the page's normal download.

const loadDeps = async () => {
  const [{ strFromU8, strToU8, unzipSync, zipSync }, { XMLParser }] = await Promise.all([
    import("fflate"),
    import("fast-xml-parser"),
  ]);
  return { strFromU8, strToU8, unzipSync, zipSync, XMLParser };
};

const HELP: readonly string[] = [
  "ルートの取り込みシートの書き方",
  "",
  "・「ルート」シートに 1 ルート 1 行、「経由地」シートに 1 経由地 1 行で書きます。1 行目の見出しは変えないでください。",
  "・ルート番号は、歩く順の番号です（1 が最初のルート）。今あるルートはその番号の行で上書きされ、一番後ろの次の番号なら新しいルートが作られます。",
  "・空のセルは「今のまま」です。空にしたいときは、サイトの編集画面で消してください。",
  "・新しいルートや経由地を作る行には、名前（日本語）が必要です。",
  "・経由地の番号は、そのルートの経由地を歩く順に数えた番号です（1 が最初。曲がり角やトイレも数えます）。",
  "・種類は、次のどれかで書きます：" + Object.values(KIND_NAMES).join("、") + "。",
  "・スタンプを押せるは、「はい」か「いいえ」です。空のときは、種類で決まります（寺社・経塚・見どころ・その他は「はい」、それ以外は「いいえ」）。「はい」の経由地を公開するには、現地の許可の確認が必要です。",
  "・写真は、ファイル名（例：route-01.jpg）か、https で始まるリンクを書きます。ファイル名の場合は、取り込むときに同じ名前の写真ファイルを一緒に選んでください。JPEG・PNG・WebP、1 枚 4 MB までです。",
  "・緯度・経度は、両方書いたときだけ取り込まれます。取り込んだ位置は「位置を確認していない」状態になり、公開できません。出どころを調べて、サイトの編集画面で「位置を確認した」にしてください。",
  "・取り込みでは、何も公開されません。公開は、サイトの編集画面で行います。",
  "・都道府県は、次のどれかです：" + Object.values(PREFECTURE_NAMES).join("、"),
];

export type CellValue = string | number | boolean | null | undefined;
export type CellStyle = "bold" | "wrap" | "title";
export type CellInput = CellValue | { value: CellValue; style?: CellStyle };

export interface ValidationRule {
  col: number; // 1-based column index
  fromRow: number;
  toRow: number;
  choices: readonly string[];
}

export interface WriteSheet {
  name: string;
  widths?: readonly number[];
  freezeTopRow?: boolean;
  rows: readonly (readonly CellInput[])[];
  validations?: readonly ValidationRule[];
}

export interface ParsedSheet {
  name: string;
  rows: { line: number; cells: Map<number, string> }[];
}

const STYLE_INDEX: Record<CellStyle, number> = { bold: 1, wrap: 2, title: 3 };

const escXml = (s: string): string =>
  s
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const colName = (col: number): string => {
  let n = col;
  let out = "";
  while (n > 0) {
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
};

const colIndex = (ref: string | undefined, fallback: number): number => {
  if (!ref) return fallback;
  let col = 0;
  for (let i = 0; i < ref.length; i++) {
    const code = ref.charCodeAt(i);
    if (code === 36) continue; // '$'
    if (code >= 65 && code <= 90) col = col * 26 + (code - 64);
    else if (code >= 97 && code <= 122) col = col * 26 + (code - 96);
    else break;
  }
  return col > 0 ? col : fallback;
};

const unwrapCell = (input: CellInput): { value: CellValue; style?: CellStyle } =>
  input !== null && typeof input === "object" ? input : { value: input };

const asArray = (v: unknown): unknown[] => (v == null ? [] : Array.isArray(v) ? v : [v]);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const asRecords = (v: unknown): Record<string, unknown>[] => asArray(v).filter(isRecord);

const textOf = (node: unknown): string => {
  if (typeof node === "string") return node;
  if (typeof node === "number" || typeof node === "boolean") return String(node);
  if (node && typeof node === "object" && "#text" in node) {
    return String((node as { "#text": unknown })["#text"] ?? "");
  }
  return "";
};

// Reads <si> or <is> while ignoring Japanese Excel furigana (<rPh>) runs.
const richTextOf = (node: unknown): string => {
  if (!node || typeof node !== "object") return textOf(node);
  const obj = node as { t?: unknown; r?: unknown };
  if (obj.t !== undefined) return textOf(obj.t);
  if (obj.r !== undefined) {
    return asArray(obj.r)
      .map((run) => (run && typeof run === "object" && "t" in run ? textOf((run as { t?: unknown }).t) : ""))
      .join("");
  }
  return "";
};

const cellTextOf = (c: Record<string, unknown>, sharedStrings: readonly string[]): string | null => {
  const type = String(c["@_t"] ?? "");
  if (type === "s") {
    if (c.v === undefined) return null;
    const idx = Number(textOf(c.v));
    return Number.isInteger(idx) && idx >= 0 ? (sharedStrings[idx] ?? "") : "";
  }
  if (type === "inlineStr") {
    return c.is !== undefined ? richTextOf(c.is) : null;
  }
  if (c.v === undefined) return null;
  const raw = textOf(c.v);
  if (type === "b") {
    const trimmed = raw.trim().toLowerCase();
    return trimmed === "1" || trimmed === "true" ? "true" : "false";
  }
  if (type === "str" || type === "e") return raw;
  const trimmed = raw.trim();
  if (trimmed === "") return "";
  const num = Number(trimmed);
  return Number.isFinite(num) ? String(num) : raw;
};

const normalizeTarget = (target: string): string => {
  const clean = target.replace(/\\/g, "/");
  if (clean.startsWith("/")) return clean.slice(1);
  if (clean.startsWith("xl/")) return clean;
  return `xl/${clean.replace(/^\.\//, "")}`;
};

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="14"/><name val="Calibri"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;

/** Builds an .xlsx byte array from worksheet definitions. */
export async function writeWorkbook(sheets: readonly WriteSheet[]): Promise<Uint8Array<ArrayBuffer>> {
  const { strToU8, zipSync } = await loadDeps();

  const stringIndex = new Map<string, number>();
  const strings: string[] = [];
  let stringRefs = 0;
  const intern = (s: string): number => {
    stringRefs++;
    const existing = stringIndex.get(s);
    if (existing !== undefined) return existing;
    const idx = strings.length;
    strings.push(s);
    stringIndex.set(s, idx);
    return idx;
  };

  const entries: Record<string, Uint8Array> = {};

  sheets.forEach((sheet, idx) => {
    const viewsXml = sheet.freezeTopRow
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>`
      : "";

    const colsXml =
      sheet.widths && sheet.widths.length > 0
        ? `<cols>${sheet.widths
            .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
            .join("")}</cols>`
        : "";

    const rowsXml = sheet.rows
      .map((row, rIdx) => {
        const r = rIdx + 1;
        const cellsXml: string[] = [];
        row.forEach((rawCell, cIdx) => {
          const { value, style } = unwrapCell(rawCell);
          const ref = `${colName(cIdx + 1)}${r}`;
          const sAttr = style ? ` s="${STYLE_INDEX[style]}"` : "";
          if (value === null || value === undefined || value === "") {
            if (style) cellsXml.push(`<c r="${ref}"${sAttr}/>`);
            return;
          }
          if (typeof value === "number" && Number.isFinite(value)) {
            cellsXml.push(`<c r="${ref}"${sAttr}><v>${value}</v></c>`);
            return;
          }
          if (typeof value === "boolean") {
            cellsXml.push(`<c r="${ref}"${sAttr} t="b"><v>${value ? 1 : 0}</v></c>`);
            return;
          }
          cellsXml.push(`<c r="${ref}"${sAttr} t="s"><v>${intern(String(value))}</v></c>`);
        });
        return `<row r="${r}">${cellsXml.join("")}</row>`;
      })
      .join("");

    const validationsXml =
      sheet.validations && sheet.validations.length > 0
        ? `<dataValidations count="${sheet.validations.length}">${sheet.validations
            .map((v) => {
              const col = colName(v.col);
              const formula = escXml(`"${v.choices.join(",")}"`);
              return `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="${col}${v.fromRow}:${col}${v.toRow}"><formula1>${formula}</formula1></dataValidation>`;
            })
            .join("")}</dataValidations>`
        : "";

    entries[`xl/worksheets/sheet${idx + 1}.xml`] = strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
        viewsXml +
        colsXml +
        `<sheetData>${rowsXml}</sheetData>` +
        validationsXml +
        `</worksheet>`,
    );
  });

  entries["[Content_Types].xml"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      `<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>` +
      sheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join("") +
      `</Types>`,
  );

  entries["_rels/.rels"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`,
  );

  entries["xl/workbook.xml"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets>` +
      sheets.map((s, i) => `<sheet name="${escXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") +
      `</sheets>` +
      `</workbook>`,
  );

  entries["xl/_rels/workbook.xml.rels"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      sheets
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join("") +
      `<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `<Relationship Id="rIdStrings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
      `</Relationships>`,
  );

  entries["xl/styles.xml"] = strToU8(STYLES_XML);

  entries["xl/sharedStrings.xml"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${stringRefs}" uniqueCount="${strings.length}">` +
      strings.map((s) => `<si><t xml:space="preserve">${escXml(s)}</t></si>`).join("") +
      `</sst>`,
  );

  return new Uint8Array(zipSync(entries, { level: 6 }));
}

/** Parses all worksheets from an .xlsx buffer, or null when the bytes are not a valid workbook. */
export async function readWorkbook(buffer: ArrayBuffer): Promise<ParsedSheet[] | null> {
  const { strFromU8, unzipSync, XMLParser } = await loadDeps();
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(buffer));
  } catch {
    return null;
  }
  const wbBytes = files["xl/workbook.xml"];
  const relsBytes = files["xl/_rels/workbook.xml.rels"];
  if (!wbBytes || !relsBytes) return null;

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    removeNSPrefix: true,
    parseTagValue: false,
    trimValues: false,
  });

  try {
    const wbDoc = parser.parse(strFromU8(wbBytes));
    const relsDoc = parser.parse(strFromU8(relsBytes));

    const relTarget = new Map<string, string>();
    for (const rel of asRecords(relsDoc?.Relationships?.Relationship)) {
      const id = String(rel["@_Id"] ?? "");
      const target = String(rel["@_Target"] ?? "");
      if (id && target) relTarget.set(id, normalizeTarget(target));
    }

    const sharedStrings: string[] = [];
    const sstBytes = files["xl/sharedStrings.xml"];
    if (sstBytes) {
      const sstDoc = parser.parse(strFromU8(sstBytes));
      for (const si of asArray(sstDoc?.sst?.si)) {
        sharedStrings.push(richTextOf(si));
      }
    }

    const out: ParsedSheet[] = [];
    for (const s of asRecords(wbDoc?.workbook?.sheets?.sheet)) {
      const name = String(s["@_name"] ?? "");
      const rId = String(s["@_id"] ?? "");
      const path = relTarget.get(rId);
      const sheetBytes = path ? files[path] : undefined;
      if (!name || !sheetBytes) continue;

      const sheetDoc = parser.parse(strFromU8(sheetBytes));
      const rows: { line: number; cells: Map<number, string> }[] = [];
      let prevRow = 0;
      for (const rowNode of asRecords(sheetDoc?.worksheet?.sheetData?.row)) {
        const parsedR = Number(rowNode["@_r"]);
        const line = Number.isInteger(parsedR) && parsedR > 0 ? parsedR : prevRow + 1;
        prevRow = line;

        const cells = new Map<number, string>();
        let prevCol = 0;
        for (const c of asRecords(rowNode.c)) {
          const col = colIndex(typeof c["@_r"] === "string" ? c["@_r"] : undefined, prevCol + 1);
          prevCol = col;
          const val = cellTextOf(c, sharedStrings);
          if (val !== null) cells.set(col, val);
        }
        rows.push({ line, cells });
      }
      out.push({ name, rows });
    }
    return out;
  } catch {
    return null;
  }
}

/** The template: the two sheets with their headings, a drop-down for the prefecture, and a sheet that says how to fill it in. */
export async function templateBlob(): Promise<Blob> {
  const choices = {
    prefecture: Object.values(PREFECTURE_NAMES),
    kind: Object.values(KIND_NAMES),
    yesno: ["はい", "いいえ"],
  } as const;

  const dataSheets: WriteSheet[] = (
    [
      [ROUTE_SHEET, ROUTE_COLUMNS],
      [PLACE_SHEET, PLACE_COLUMNS],
    ] as const
  ).map(([name, columns]) => ({
    name,
    freezeTopRow: true,
    widths: columns.map((c) => Math.max(14, c.header.length * 2.2)),
    rows: [columns.map((c) => ({ value: c.header, style: "bold" as const }))],
    validations: columns.flatMap((c, i) =>
      c.kind in choices
        ? [{ col: i + 1, fromRow: 2, toRow: 500, choices: choices[c.kind as keyof typeof choices] }]
        : [],
    ),
  }));

  const helpSheet: WriteSheet = {
    name: HELP_SHEET,
    widths: [110],
    rows: HELP.map((line, i) => [{ value: line, style: i === 0 ? "title" : "wrap" }]),
  };

  const bytes = await writeWorkbook([...dataSheets, helpSheet]);
  return new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/** The rows of the two sheets, or null when the file is not one made from the template. */
export async function readSheets(file: File): Promise<{ routes: SheetRow[]; places: SheetRow[] } | null> {
  const sheets = await readWorkbook(await file.arrayBuffer());
  if (!sheets) return null;
  const routes = sheets.find((s) => s.name === ROUTE_SHEET);
  const places = sheets.find((s) => s.name === PLACE_SHEET);
  if (!routes || !places) return null;

  const rowsOf = (sheet: ParsedSheet): SheetRow[] => {
    const headerRow = sheet.rows.find((r) => r.line === 1);
    const headers = new Map<number, string>();
    headerRow?.cells.forEach((text, col) => headers.set(col, text.trim()));

    const out: SheetRow[] = [];
    for (const row of sheet.rows) {
      if (row.line <= 1) continue;
      const cells: Record<string, string> = {};
      row.cells.forEach((text, col) => {
        const header = headers.get(col);
        if (header) cells[header] = text;
      });
      if (Object.keys(cells).length > 0) out.push({ line: row.line, cells });
    }
    return out;
  };

  return { routes: rowsOf(routes), places: rowsOf(places) };
}