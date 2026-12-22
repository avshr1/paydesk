import { describe, expect, it } from "vitest";
import { containsText, escapeLike, parseQuery } from "@/lib/search";

describe("parseQuery", () => {
  it("trims and caps the search", () => {
    expect(parseQuery("  grace ")).toBe("grace");
    expect(parseQuery("x".repeat(500))).toHaveLength(100);
  });

  it.each([undefined, "", "   ", ["a", "b"]])("ignores %j", (value) => {
    expect(parseQuery(value)).toBeUndefined();
  });
});

describe("escapeLike", () => {
  it("escapes SQL wildcards and the escape character", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
    expect(escapeLike("INV-0001")).toBe("INV-0001");
  });
});

describe("containsText", () => {
  it("ignores case and escapes wildcards", () => {
    expect(containsText("50%")).toEqual({
      contains: "50\\%",
      mode: "insensitive",
    });
  });
});
