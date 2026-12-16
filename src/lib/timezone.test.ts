import { describe, expect, it } from "vitest";
import { dayInTimeZone, parseTimeZone } from "@/lib/timezone";

describe("parseTimeZone", () => {
  it("accepts a real time zone", () => {
    expect(parseTimeZone("America/New_York")).toBe("America/New_York");
  });

  it.each([undefined, "", "Mars/Olympus", "<script>"])(
    "falls back to UTC for %j",
    (value) => {
      expect(parseTimeZone(value)).toBe("UTC");
    },
  );
});

describe("dayInTimeZone", () => {
  it("gives the user's day, not the UTC day", () => {
    // 7:54 PM on Dec 15 in New York.
    const evening = new Date("2026-12-16T00:54:00Z");

    expect(dayInTimeZone(evening, "America/New_York")).toBe("2026-12-15");
    expect(dayInTimeZone(evening, "UTC")).toBe("2026-12-16");
    expect(dayInTimeZone(evening, "Asia/Tokyo")).toBe("2026-12-16");
  });

  it("pads months and days, and crosses years", () => {
    const newYear = new Date("2027-01-01T03:00:00Z");

    expect(dayInTimeZone(newYear, "America/New_York")).toBe("2026-12-31");
    expect(dayInTimeZone(newYear, "UTC")).toBe("2027-01-01");
  });
});
