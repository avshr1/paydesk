import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatTimestamp,
  parseDateOnly,
  toDateInputValue,
} from "@/lib/dates";

describe("dates", () => {
  it("round-trips a calendar day", () => {
    expect(toDateInputValue(parseDateOnly("2026-11-15"))).toBe("2026-11-15");
  });

  it("formats in UTC so the day never shifts", () => {
    expect(formatDate(parseDateOnly("2026-01-01"))).toBe("Jan 1, 2026");
  });

  it("shows moments in the viewer's time zone, with its name", () => {
    const evening = new Date("2026-12-16T00:54:00Z");

    expect(formatTimestamp(evening, "America/New_York")).toMatch(
      /^Dec 15, 2026, 7:54\sPM EST$/,
    );
    expect(formatTimestamp(evening, "UTC")).toMatch(
      /^Dec 16, 2026, 12:54\sAM UTC$/,
    );
  });
});
