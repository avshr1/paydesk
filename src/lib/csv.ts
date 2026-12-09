// CSV for spreadsheets, following RFC 4180, with protection against formula
// injection: a cell starting with =, +, -, @, tab, or carriage return would be
// run as a formula by Excel or Sheets, so it gets a leading apostrophe.

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  // Numbers are written as numbers so spreadsheets can add them up.
  if (typeof value === "number") return String(value);

  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  // CRLF line endings, as RFC 4180 and Excel expect.
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
