import { InvoiceStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { statusWhere } from "@/lib/invoice-filters";
import { revenueByMonth } from "@/lib/revenue";

const { DRAFT, SENT, PAID, OVERDUE } = InvoiceStatus;

function sumInvoices(
  where: Parameters<typeof db.invoice.aggregate>[0]["where"],
) {
  return db.invoice.aggregate({
    where,
    _sum: { totalCents: true },
    _count: true,
  });
}

// Totals are computed by the database, not by loading every invoice. Overdue
// includes SENT invoices past their due date, so it's right even between runs
// of the daily job that marks them OVERDUE.
export async function getDashboardSummary(
  userId: string,
  now: Date = new Date(),
) {
  const [paid, outstanding, overdue, invoiceCount, draftCount] =
    await Promise.all([
      sumInvoices({ userId, status: PAID }),
      sumInvoices({ userId, status: { in: [SENT, OVERDUE] } }),
      sumInvoices({
        userId,
        ...statusWhere(OVERDUE, now),
      }),
      db.invoice.count({ where: { userId } }),
      db.invoice.count({ where: { userId, status: DRAFT } }),
    ]);

  return {
    invoiceCount,
    draftCount,
    paidCents: paid._sum.totalCents ?? 0,
    paidCount: paid._count,
    outstandingCents: outstanding._sum.totalCents ?? 0,
    outstandingCount: outstanding._count,
    overdueCents: overdue._sum.totalCents ?? 0,
    overdueCount: overdue._count,
  };
}

export function listRecentInvoices(userId: string) {
  return db.invoice.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 5,
    include: { client: { select: { name: true } } },
  });
}

const REVENUE_MONTHS = 12;

// Paid invoices by the month they were paid. Grouped here rather than in SQL,
// because Postgres doesn't accept every time zone name a browser can send.
export async function getMonthlyRevenue(
  userId: string,
  timeZone: string,
  now: Date = new Date(),
) {
  // A month more than needed, so time zones can't cut off the first one;
  // revenueByMonth ignores the extra.
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - REVENUE_MONTHS, 1),
  );
  const payments = await db.invoice.findMany({
    where: { userId, status: PAID, paidAt: { gte: start } },
    select: { paidAt: true, totalCents: true },
  });

  return revenueByMonth(payments, timeZone, now, REVENUE_MONTHS);
}
