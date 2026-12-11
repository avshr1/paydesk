import type { Prisma } from "@/generated/prisma/client";
import { InvoiceStatus } from "@/generated/prisma/enums";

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

// The matching database filter, always scoped to the owner.
export function invoiceWhere(
  userId: string,
  { status, query }: InvoiceFilters,
): Prisma.InvoiceWhereInput {
  const contains = query && {
    contains: escapeLike(query),
    mode: "insensitive" as const,
  };
  return {
    userId,
    ...(status && { status }),
    ...(contains && {
      OR: [
        { number: contains },
        { client: { name: contains } },
        { client: { company: contains } },
      ],
    }),
  };
}

// A link to `path` that keeps the given filters.
export function filterHref(
  path: string,
  { status, query }: InvoiceFilters,
): string {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (query) params.set("q", query);
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}
