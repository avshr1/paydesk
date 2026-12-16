import type { NextRequest } from "next/server";
import { getLoggedInUser } from "@/lib/session";
import { dayInTimeZone } from "@/lib/timezone";
import { getUserTimeZone } from "@/lib/user-timezone";
import { toCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { toDateInputValue } from "@/lib/dates";
import { invoiceWhere, parseInvoiceFilters } from "@/lib/invoice-filters";
import { displayStatus } from "@/lib/invoice-status";

const dollars = (cents: number) => cents / 100;

// Invoices as a CSV for accounting, with the same filters as the invoices
// page. Only the logged-in user's own invoices.
export async function GET(request: NextRequest) {
  const userId = (await getLoggedInUser())?.id;
  if (!userId) return new Response("Not found", { status: 404 });

  const filters = parseInvoiceFilters(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  const invoices = await db.invoice.findMany({
    where: invoiceWhere(userId, filters),
    orderBy: { issueDate: "asc" },
    include: { client: { select: { name: true, company: true, email: true } } },
  });

  // Issue and due dates are plain days, but paidAt is a moment in time.
  const timeZone = await getUserTimeZone();
  const csv = toCsv([
    [
      "Number",
      "Client",
      "Company",
      "Client email",
      "Status",
      "Issue date",
      "Due date",
      "Paid date",
      "Subtotal",
      "Tax",
      "Total",
      "Currency",
    ],
    ...invoices.map((invoice) => [
      invoice.number,
      invoice.client.name,
      invoice.client.company,
      invoice.client.email,
      displayStatus(invoice),
      toDateInputValue(invoice.issueDate),
      toDateInputValue(invoice.dueDate),
      invoice.paidAt ? dayInTimeZone(invoice.paidAt, timeZone) : null,
      dollars(invoice.subtotalCents),
      dollars(invoice.taxCents),
      dollars(invoice.totalCents),
      invoice.currency.toUpperCase(),
    ]),
  ]);

  const day = dayInTimeZone(new Date(), timeZone);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="paydesk-invoices-${day}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
