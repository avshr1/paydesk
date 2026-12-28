import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/confirm-button";
import { CopyButton } from "@/components/copy-button";
import { InvoiceDocument } from "@/components/invoice-document";
import { StatusBadge } from "@/components/status-badge";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { isEmailConfigured } from "@/lib/email";
import { publicInvoiceUrl } from "@/lib/invoice-delivery";
import { isEditable } from "@/lib/invoice-status";
import { getInvoice } from "@/lib/invoices";
import { formatCents } from "@/lib/money";
import { requireUserId } from "@/lib/session";
import { getUserTimeZone } from "@/lib/user-timezone";
import {
  backToDraft,
  deleteInvoice,
  duplicate,
  markPaid,
  markSent,
  markUnpaid,
  resendInvoiceEmail,
  sendInvoice,
} from "../actions";
import { SendInvoiceForm } from "./send-invoice-form";

export const metadata: Metadata = { title: "Invoice · Paydesk" };

export default async function InvoicePage({
  params,
}: PageProps<"/invoices/[id]">) {
  const { id } = await params;
  const userId = await requireUserId();

  const [invoice, timeZone] = await Promise.all([
    getInvoice(userId, id),
    getUserTimeZone(),
  ]);
  if (!invoice) notFound();

  // Paid with no card payment on record: marked paid by hand.
  const paidByHand = invoice.status === "PAID" && invoice.payments.length === 0;

  // "Mark as sent" can be undone until the client has been emailed. The rule
  // itself is enforced by returnToDraft.
  const canReturnToDraft =
    (invoice.status === "SENT" || invoice.status === "OVERDUE") &&
    invoice.payments.length === 0 &&
    !invoice.emailLogs.some((log) => log.status === "SENT");

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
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
        <div className="flex flex-wrap items-start gap-3">
          {/* A plain link, not <Link>: it downloads a file, not a page. */}
          <a
            href={`/invoices/${invoice.id}/pdf`}
            download
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
          >
            Download PDF
          </a>
          {/* Repeat billing: copy into a new draft. Not for archived clients,
              which can't be billed again until restored. */}
          {!invoice.client.archivedAt && (
            <form action={duplicate.bind(null, invoice.id)}>
              <button
                type="submit"
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
              >
                Duplicate
              </button>
            </form>
          )}
          {isEditable(invoice.status) && (
            <>
              <Link
                href={`/invoices/${invoice.id}/edit`}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
              >
                Edit draft
              </Link>
              <SendInvoiceForm
                mode="mark"
                isMain={!isEmailConfigured}
                action={markSent.bind(null, invoice.id)}
                clientEmail={invoice.client.email}
              />
              {isEmailConfigured && (
                <SendInvoiceForm
                  action={sendInvoice.bind(null, invoice.id)}
                  clientEmail={invoice.client.email}
                />
              )}
            </>
          )}
          {isEmailConfigured &&
            (invoice.status === "SENT" || invoice.status === "OVERDUE") && (
              <SendInvoiceForm
                mode="resend"
                action={resendInvoiceEmail.bind(null, invoice.id)}
                clientEmail={invoice.client.email}
              />
            )}
          {(invoice.status === "SENT" || invoice.status === "OVERDUE") && (
            <form action={markPaid.bind(null, invoice.id)}>
              <ConfirmButton
                confirmMessage={`Mark ${invoice.number} as paid? Use this for payments received outside Paydesk, like a bank transfer.`}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-900"
              >
                Mark as paid
              </ConfirmButton>
            </form>
          )}
          {canReturnToDraft && (
            <form action={backToDraft.bind(null, invoice.id)}>
              <ConfirmButton
                confirmMessage={`Move ${invoice.number} back to draft? You can edit it again, and the client link stops working until you send it.`}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-900"
              >
                Back to draft
              </ConfirmButton>
            </form>
          )}
          {/* Only a manual "paid" can be undone, never a card payment. */}
          {invoice.status === "PAID" && invoice.payments.length === 0 && (
            <form action={markUnpaid.bind(null, invoice.id)}>
              <ConfirmButton
                confirmMessage={`Mark ${invoice.number} as unpaid again?`}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-900"
              >
                Mark as unpaid
              </ConfirmButton>
            </form>
          )}
        </div>
      </div>

      {isEditable(invoice.status) && !isEmailConfigured && (
        <p className="rounded-lg bg-zinc-100 px-4 py-3 text-sm dark:bg-zinc-900">
          Paydesk can&apos;t send emails yet. When this invoice is ready, mark
          it as sent and you&apos;ll get a link to share with your client.
        </p>
      )}

      <InvoiceDocument
        invoice={invoice}
        clientHref={`/clients/${invoice.client.id}`}
      />

      {!isEditable(invoice.status) && (
        <section aria-labelledby="client-link" className="flex flex-col gap-2">
          <h2
            id="client-link"
            className="text-xs font-medium text-zinc-500 uppercase dark:text-zinc-400"
          >
            Client link
          </h2>
          <div className="flex items-center gap-3">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900">
              {publicInvoiceUrl(invoice.publicToken)}
            </code>
            <CopyButton value={publicInvoiceUrl(invoice.publicToken)} />
          </div>
        </section>
      )}

      {(invoice.payments.length > 0 || paidByHand) && (
        <section aria-labelledby="payments" className="flex flex-col gap-2">
          <h2
            id="payments"
            className="text-xs font-medium text-zinc-500 uppercase dark:text-zinc-400"
          >
            Payments
          </h2>
          <ul className="flex flex-col gap-1 text-sm">
            {invoice.payments.map((payment) => (
              <li key={payment.id}>
                <span className="font-medium tabular-nums">
                  {formatCents(payment.amountCents, invoice.currency)}
                </span>{" "}
                paid by card on {formatTimestamp(payment.createdAt, timeZone)}
                {/* The webhook only marks an invoice paid when the amount
                    matches; flag any payment that didn't, so it gets noticed. */}
                {payment.amountCents !== invoice.totalCents && (
                  <span className="text-red-600 dark:text-red-400">
                    {" "}
                    · doesn&apos;t match the invoice total of{" "}
                    {formatCents(invoice.totalCents, invoice.currency)}
                  </span>
                )}
              </li>
            ))}
            {paidByHand && invoice.paidAt && (
              <li>
                <span className="font-medium tabular-nums">
                  {formatCents(invoice.totalCents, invoice.currency)}
                </span>{" "}
                marked as paid by you on{" "}
                {formatTimestamp(invoice.paidAt, timeZone)}
              </li>
            )}
          </ul>
        </section>
      )}

      {invoice.emailLogs.length > 0 && (
        <section aria-labelledby="emails" className="flex flex-col gap-2">
          <h2
            id="emails"
            className="text-xs font-medium text-zinc-500 uppercase dark:text-zinc-400"
          >
            Email history
          </h2>
          <ul className="flex flex-col gap-1 text-sm">
            {invoice.emailLogs.map((log) => (
              <li key={log.id}>
                <span
                  className={
                    log.status === "SENT"
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-red-600 dark:text-red-400"
                  }
                >
                  {log.status === "SENT" ? "Sent" : "Failed"}
                </span>{" "}
                to {log.to} on {formatTimestamp(log.createdAt, timeZone)}
                {log.error && (
                  <span className="text-zinc-500 dark:text-zinc-400">
                    {" "}
                    · {log.error}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {isEditable(invoice.status) && invoice.payments.length === 0 && (
        <form action={deleteInvoice.bind(null, invoice.id)}>
          <ConfirmButton
            confirmMessage={`Delete draft ${invoice.number}? This can't be undone.`}
            className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
          >
            Delete draft
          </ConfirmButton>
        </form>
      )}

      <Link
        href="/invoices"
        className="text-sm text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        Back to invoices
      </Link>
    </div>
  );
}
