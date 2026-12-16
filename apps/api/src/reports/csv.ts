/** One CSV text. Excel needs the BOM to read Japanese, and runs a cell that starts like a formula, so those get a leading '. */
export function toCsv(rows: (string | number)[][], bom = true): string {
  const cell = (v: string | number) => {
    let s = String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return (bom ? "﻿" : "") + rows.map((r) => `${r.map(cell).join(",")}\r\n`).join("");
}
