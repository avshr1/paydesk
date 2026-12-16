import { dayInTimeZone } from "@/lib/timezone";

export type MonthRevenue = {
  month: string; // "2026-11"
  label: string; // "Nov"
  cents: number;
};

// Adds up payments into one entry per month for the last `count` months,
// oldest first, including months with none. A payment belongs to the month it
// was in the user's time zone. Payments outside those months are ignored.
export function revenueByMonth(
  payments: { paidAt: Date | null; totalCents: number }[],
  timeZone: string,
  now: Date = new Date(),
  count = 12,
): MonthRevenue[] {
  const monthOf = (date: Date) => dayInTimeZone(date, timeZone).slice(0, 7);

  const byMonth = new Map<string, number>();
  for (const { paidAt, totalCents } of payments) {
    if (!paidAt) continue;
    const month = monthOf(paidAt);
    byMonth.set(month, (byMonth.get(month) ?? 0) + totalCents);
  }

  const thisMonth = new Date(`${monthOf(now)}-01T00:00:00Z`);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(thisMonth);
    date.setUTCMonth(date.getUTCMonth() - (count - 1 - index));
    const month = date.toISOString().slice(0, 7);
    return {
      month,
      label: date.toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
      cents: byMonth.get(month) ?? 0,
    };
  });
}
