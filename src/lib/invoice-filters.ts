import type { Prisma } from "@/generated/prisma/client";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { pastDueCutoff } from "@/lib/invoice-status";

// One place for the invoice list's filters, shared by the invoices page and
// the CSV export so the export always matches what's on screen.
export type InvoiceFilters = { status?: InvoiceStatus; query?: string };

const MAX_QUERY_LENGTH = 100;

// Reads filters from URL parameters. Anything unrecognised is ignored.
export function parseInvoiceFilters(params: {
  status?: unknown;
  q?: unknown;
}): InvoiceFilters {
  const status = Object.values(InvoiceStatus).find((s) => s === params.status);
  const query =
    typeof params.q === "string"
      ? params.q.trim().slice(0, MAX_QUERY_LENGTH)
      : "";
  return { ...(status && { status }), ...(query && { query }) };
}

// Prisma passes % and _ through to SQL LIKE as wildcards, so searching for
// "50%" would match far too much. Escape them to search for the characters.
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

// The database version of displayStatus: a late SENT invoice counts as
// OVERDUE, not SENT, even before the daily job has updated it.
export function statusWhere(
  status: InvoiceStatus,
  now: Date = new Date(),
): Prisma.InvoiceWhereInput {
  const { SENT, OVERDUE } = InvoiceStatus;
  const cutoff = pastDueCutoff(now);
  if (status === SENT) return { status, dueDate: { gt: cutoff } };
  if (status === OVERDUE) {
    return {
      OR: [{ status }, { status: SENT, dueDate: { lte: cutoff } }],
    };
  }
  return { status };
}

// The matching database filter, always scoped to the owner.
export function invoiceWhere(
  userId: string,
  { status, query }: InvoiceFilters,
  now: Date = new Date(),
): Prisma.InvoiceWhereInput {
  const contains = query && {
    contains: escapeLike(query),
    mode: "insensitive" as const,
  };
  return {
    userId,
    // Nested under AND, because the search below has its own OR.
    ...(status && { AND: statusWhere(status, now) }),
    ...(contains && {
      OR: [
        { number: contains },
        { client: { name: contains } },
        { client: { company: contains } },
      ],
    }),
  };
}

// A link to `path` that keeps the given filters. Changing a filter starts
// again at page 1, so `page` is only passed by the page links.
export function filterHref(
  path: string,
  { status, query }: InvoiceFilters,
  page = 1,
): string {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (query) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}
