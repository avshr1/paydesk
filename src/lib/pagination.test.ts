import { describe, expect, it } from "vitest";
import { pageWindow, parsePage } from "@/lib/pagination";

describe("parsePage", () => {
  it("reads a page number", () => {
    expect(parsePage("3")).toBe(3);
  });

  it.each([undefined, "", "0", "-2", "1.5", "abc", "9999999", ["2", "3"]])(
    "treats %j as page 1",
    (value) => {
      expect(parsePage(value)).toBe(1);
    },
  );
});

describe("pageWindow", () => {
  it("skips the earlier pages", () => {
    expect(pageWindow(3, 100, 25)).toEqual({
      page: 3,
      pageCount: 4,
      skip: 50,
      take: 25,
    });
  });

  it("counts a partly full last page", () => {
    expect(pageWindow(1, 26, 25).pageCount).toBe(2);
    expect(pageWindow(1, 25, 25).pageCount).toBe(1);
  });

  it("shows the last page for a page past the end", () => {
    expect(pageWindow(9, 30, 25)).toMatchObject({ page: 2, skip: 25 });
  });

  it("has one empty page when there's nothing", () => {
    expect(pageWindow(4, 0, 25)).toEqual({
      page: 1,
      pageCount: 1,
      skip: 0,
      take: 25,
    });
  });
});
