import type { Prisma } from "@/generated/prisma/client";
import { InvoiceStatus } from "@/generated/prisma/enums";

// One place for the invoice list's filters, shared by the invoices page and
// the CSV export so the export always matches what's on screen.
export type InvoiceFilters = { status?: InvoiceStatus };

// Reads filters from URL parameters. Anything unrecognised is ignored.
export function parseInvoiceFilters(params: {
  status?: unknown;
}): InvoiceFilters {
  const status = Object.values(InvoiceStatus).find((s) => s === params.status);
  return { ...(status && { status }) };
}

// The matching database filter, always scoped to the owner.
export function invoiceWhere(
  userId: string,
  { status }: InvoiceFilters,
): Prisma.InvoiceWhereInput {
  return { userId, ...(status && { status }) };
}

// A link to `path` that keeps the given filters.
export function filterHref(path: string, { status }: InvoiceFilters): string {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}
