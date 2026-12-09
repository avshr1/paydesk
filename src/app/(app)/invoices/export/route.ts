import type { NextRequest } from "next/server";
import { auth } from "@/auth";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { toCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { toDateInputValue } from "@/lib/dates";

const dollars = (cents: number) => cents / 100;

function isStatus(value: string | null): value is InvoiceStatus {
  return Object.values(InvoiceStatus).includes(value as InvoiceStatus);
}

// Every invoice as a CSV for accounting, optionally filtered by ?status=,
// like the invoices page. Only the logged-in user's own invoices.
export async function GET(request: NextRequest) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return new Response("Not found", { status: 404 });

  const status = request.nextUrl.searchParams.get("status");
  const invoices = await db.invoice.findMany({
    where: { userId, ...(isStatus(status) && { status }) },
    orderBy: { issueDate: "asc" },
    include: { client: { select: { name: true, company: true, email: true } } },
  });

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
      invoice.status,
      toDateInputValue(invoice.issueDate),
      toDateInputValue(invoice.dueDate),
      invoice.paidAt ? toDateInputValue(invoice.paidAt) : null,
      dollars(invoice.subtotalCents),
      dollars(invoice.taxCents),
      dollars(invoice.totalCents),
      invoice.currency.toUpperCase(),
    ]),
  ]);

  const day = toDateInputValue(new Date());
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="paydesk-invoices-${day}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
