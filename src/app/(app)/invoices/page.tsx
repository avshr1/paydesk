import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { formatDate } from "@/lib/dates";
import { filterHref, parseInvoiceFilters } from "@/lib/invoice-filters";
import { formatStatus } from "@/lib/invoice-format";
import { listInvoicePage } from "@/lib/invoices";
import { formatCents } from "@/lib/money";
import { parsePage } from "@/lib/pagination";
import { requireUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Invoices · Paydesk" };

const statuses = [undefined, ...Object.values(InvoiceStatus)] as const;

const pageLinkClass =
  "rounded-lg border border-zinc-300 px-3 py-1.5 font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900";

function Pagination({
  page,
  pageCount,
  total,
  hrefFor,
}: {
  page: number;
  pageCount: number;
  total: number;
  hrefFor: (page: number) => string;
}) {
  return (
    <nav
      aria-label="Pages"
      className="flex items-center justify-between gap-4 text-sm"
    >
      <p className="text-zinc-600 dark:text-zinc-400">
        Page {page} of {pageCount} · {total} invoices
      </p>
      <div className="flex gap-2">
        {page > 1 && (
          <Link href={hrefFor(page - 1)} className={pageLinkClass}>
            Previous
          </Link>
        )}
        {page < pageCount && (
          <Link href={hrefFor(page + 1)} className={pageLinkClass}>
            Next
          </Link>
        )}
      </div>
    </nav>
  );
}

export default async function InvoicesPage({
  searchParams,
}: PageProps<"/invoices">) {
  const params = await searchParams;
  const filters = parseInvoiceFilters(params);
  const { status, query } = filters;
  const isFiltered = Boolean(status || query);
  const userId = await requireUserId();
  const { invoices, total, page, pageCount } = await listInvoicePage(
    userId,
    filters,
    parsePage(params.page),
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Invoices</h1>
        <div className="flex items-center gap-3">
          {invoices.length > 0 && (
            // A plain link: it downloads a file. Exports every page of what's
            // shown.
            <a
              href={filterHref("/invoices/export", filters)}
              download
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              Export CSV
            </a>
          )}
          <Link
            href="/invoices/new"
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            New invoice
          </Link>
        </div>
      </div>

      {/* A plain GET form: works without JavaScript and is linkable. */}
      <form action="/invoices" role="search" className="flex gap-2">
        {status && <input type="hidden" name="status" value={status} />}
        <input
          key={query}
          type="search"
          name="q"
          defaultValue={query}
          maxLength={100}
          aria-label="Search invoices"
          placeholder="Search by number, client, or company"
          className="w-full max-w-sm rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:focus:border-zinc-100 dark:focus:ring-zinc-100/10"
        />
        <button
          type="submit"
          className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          Search
        </button>
      </form>

      <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
        {statuses.map((option) => {
          const active = option === status;
          return (
            <Link
              key={option ?? "ALL"}
              href={filterHref("/invoices", { ...filters, status: option })}
              aria-current={active ? "page" : undefined}
              className={`rounded-full px-3 py-1 text-sm ${
                active
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
              }`}
            >
              {option ? formatStatus(option) : "All"}
            </Link>
          );
        })}
      </nav>

      {invoices.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-zinc-300 px-6 py-16 text-center dark:border-zinc-700">
          <p className="font-medium">
            {isFiltered ? "No matching invoices" : "No invoices yet"}
          </p>
          {isFiltered ? (
            <Link href="/invoices" className="text-sm font-medium underline">
              Clear filters
            </Link>
          ) : (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Create an invoice to bill one of your clients.
            </p>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {invoices.map((invoice) => (
            <li key={invoice.id}>
              <Link
                href={`/invoices/${invoice.id}`}
                className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-4 hover:bg-zinc-50 sm:grid-cols-[8rem_1fr_auto_auto] dark:hover:bg-zinc-900"
              >
                <span className="font-mono text-sm">{invoice.number}</span>
                <span className="order-3 truncate text-sm text-zinc-600 sm:order-none dark:text-zinc-400">
                  {invoice.client.name} · due {formatDate(invoice.dueDate)}
                </span>
                <StatusBadge invoice={invoice} />
                <span className="order-4 text-right font-medium tabular-nums sm:order-none">
                  {formatCents(invoice.totalCents, invoice.currency)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {pageCount > 1 && (
        <Pagination
          page={page}
          pageCount={pageCount}
          total={total}
          hrefFor={(target) => filterHref("/invoices", filters, target)}
        />
      )}
    </div>
  );
}
