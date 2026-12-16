import { describe, expect, it } from "vitest";
import { revenueByMonth } from "@/lib/revenue";

const now = new Date("2026-11-08T12:00:00Z");
const paid = (paidAt: string, totalCents: number) => ({
  paidAt: new Date(paidAt),
  totalCents,
});

describe("revenueByMonth", () => {
  it("returns 12 months, oldest first, ending this month", () => {
    const months = revenueByMonth([], "UTC", now);

    expect(months).toHaveLength(12);
    expect(months[0]?.month).toBe("2025-12");
    expect(months[11]?.month).toBe("2026-11");
    expect(months[11]?.label).toBe("Nov");
  });

  it("adds up each month and fills the rest with zero", () => {
    const months = revenueByMonth(
      [paid("2026-10-02T12:00:00Z", 50000), paid("2026-10-20T12:00:00Z", 2500)],
      "UTC",
      now,
    );

    expect(months[10]).toMatchObject({ month: "2026-10", cents: 52500 });
    expect(months[9]).toMatchObject({ month: "2026-09", cents: 0 });
    expect(months.reduce((sum, m) => sum + m.cents, 0)).toBe(52500);
  });

  it("ignores payments outside the window", () => {
    const months = revenueByMonth(
      [paid("2025-11-30T12:00:00Z", 12345)],
      "UTC",
      now,
    );

    expect(months.every((m) => m.cents === 0)).toBe(true);
  });

  it("handles month-end dates without skipping a month", () => {
    const months = revenueByMonth(
      [],
      "UTC",
      new Date("2026-03-31T23:00:00Z"),
      3,
    );

    expect(months.map((m) => m.month)).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
    ]);
  });

  it("counts an evening payment in the user's month, not UTC's", () => {
    // 9 PM on Oct 31 in New York, already Nov 1 in UTC.
    const payment = paid("2026-11-01T01:00:00Z", 10000);

    const [october, november] = revenueByMonth(
      [payment],
      "America/New_York",
      now,
      2,
    );
    expect(october).toMatchObject({ month: "2026-10", cents: 10000 });
    expect(november).toMatchObject({ month: "2026-11", cents: 0 });
    expect(revenueByMonth([payment], "UTC", now, 2)[1]?.cents).toBe(10000);
  });

  it("ends on the user's current month", () => {
    // New Year's Eve in New York, already January in UTC.
    const newYearsEve = new Date("2027-01-01T03:00:00Z");

    expect(
      revenueByMonth([], "America/New_York", newYearsEve).at(-1)?.month,
    ).toBe("2026-12");
  });
});
