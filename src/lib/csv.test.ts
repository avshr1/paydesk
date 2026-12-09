import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/csv";

describe("csvCell", () => {
  it("leaves plain text and numbers alone", () => {
    expect(csvCell("Grace Hopper")).toBe("Grace Hopper");
    expect(csvCell(941.78)).toBe("941.78");
    expect(csvCell(-12.5)).toBe("-12.5"); // a real negative number stays a number
  });

  it("writes empty values as empty cells", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell("")).toBe("");
  });

  it("quotes commas, quotes, and line breaks", () => {
    expect(csvCell("Navy Labs, Inc.")).toBe('"Navy Labs, Inc."');
    expect(csvCell('The "Best" Client')).toBe('"The ""Best"" Client"');
    expect(csvCell("1 Harbor St\nArlington")).toBe('"1 Harbor St\nArlington"');
  });

  it.each(["=SUM(A1:A9)", "+1+1", "-2+3", "@cmd", "\t=1", "\r=1"])(
    "neutralises a formula-like text cell: %j",
    (value) => {
      expect(csvCell(value).replace(/^"/, "").startsWith("'")).toBe(true);
    },
  );

  it("neutralises a formula hidden behind a quote", () => {
    expect(csvCell('=HYPERLINK("http://evil.example","Click")')).toBe(
      '"\'=HYPERLINK(""http://evil.example"",""Click"")"',
    );
  });
});

describe("toCsv", () => {
  it("joins cells with commas and rows with CRLF", () => {
    expect(
      toCsv([
        ["Number", "Total"],
        ["INV-0001", 941.78],
      ]),
    ).toBe("Number,Total\r\nINV-0001,941.78\r\n");
  });
});
