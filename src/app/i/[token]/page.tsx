import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/components/invoice-document";
import { StatusBadge } from "@/components/status-badge";
import { canPayOnline } from "@/lib/checkout";
import { formatDate } from "@/lib/dates";
import { getPublicInvoice } from "@/lib/invoices";
import { formatCents } from "@/lib/money";
import { payInvoice } from "./actions";
import { PayButton } from "./pay-button";

export const metadata: Metadata = {
  title: "Invoice",
  // Anyone with the link can view it, but it should never show up in search.
  robots: { index: false, follow: false },
};

export default async function PublicInvoicePage({
  params,
  searchParams,
}: PageProps<"/i/[token]">) {
  const [{ token }, { payment }] = await Promise.all([params, searchParams]);

  const invoice = await getPublicInvoice(token);
  if (!invoice) notFound();

  const sender = invoice.user.name ?? invoice.user.email;
  const total = formatCents(invoice.totalCents, invoice.currency);
  const cancelled = payment === "cancelled" && invoice.status !== "PAID";

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-12 outline-none"
    >
      {cancelled && (
        <p
          role="status"
          className="rounded-lg bg-zinc-100 px-4 py-3 text-sm dark:bg-zinc-900"
        >
          Payment cancelled. You haven&apos;t been charged, and you can pay
          whenever you&apos;re ready.
        </p>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Invoice from {sender}
          </p>
          <div className="flex items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold">
              {invoice.number}
            </h1>
            <StatusBadge invoice={invoice} />
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Issued {formatDate(invoice.issueDate)} · Due{" "}
            {formatDate(invoice.dueDate)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {invoice.status === "PAID" ? "Paid" : "Amount due"}
          </p>
          <p className="text-2xl font-semibold tabular-nums">{total}</p>
          <div className="mt-3 flex flex-col items-end gap-2">
            {canPayOnline(invoice) ? (
              <PayButton action={payInvoice.bind(null, token)} amount={total} />
            ) : (
              invoice.status !== "PAID" && (
                <p className="max-w-xs text-sm text-zinc-600 dark:text-zinc-400">
                  To pay, contact{" "}
                  <a
                    href={`mailto:${invoice.user.email}?subject=${encodeURIComponent(`Invoice ${invoice.number}`)}`}
                    className="font-medium text-zinc-900 underline dark:text-zinc-100"
                  >
                    {sender}
                  </a>
                </p>
              )
            )}
            <a
              href={`/i/${token}/pdf`}
              download
              className="text-sm font-medium underline"
            >
              Download PDF
            </a>
          </div>
        </div>
      </div>

      <InvoiceDocument invoice={invoice} from={invoice.user} />

      <footer className="border-t border-zinc-200 pt-6 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        Sent with Paydesk. Payments run in Stripe test mode.
      </footer>
    </main>
  );
}
