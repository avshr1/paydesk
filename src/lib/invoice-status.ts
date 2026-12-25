import { InvoiceStatus } from "@/generated/prisma/enums";

// Which status changes are allowed. PAID is final. Going back to DRAFT has
// extra conditions; see returnToDraft in src/lib/invoice-delivery.ts.
const transitions: Record<InvoiceStatus, readonly InvoiceStatus[]> = {
  DRAFT: [InvoiceStatus.SENT],
  SENT: [InvoiceStatus.PAID, InvoiceStatus.OVERDUE, InvoiceStatus.DRAFT],
  OVERDUE: [InvoiceStatus.PAID, InvoiceStatus.DRAFT],
  PAID: [],
};

export function canTransition(from: InvoiceStatus, to: InvoiceStatus): boolean {
  return transitions[from].includes(to);
}

// Sent invoices are locked so they always match what the client was emailed.
// See docs/decisions.md #5.
export function isEditable(status: InvoiceStatus): boolean {
  return status === InvoiceStatus.DRAFT;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// An invoice is due through the end of its due date (UTC), and overdue after.
export function isPastDue(dueDate: Date, now: Date = new Date()): boolean {
  return now.getTime() >= dueDate.getTime() + DAY_MS;
}

// SENT invoices due on or before this moment are past due. The database
// version of isPastDue, for queries.
export function pastDueCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - DAY_MS);
}

export function shouldMarkOverdue(
  invoice: { status: InvoiceStatus; dueDate: Date },
  now: Date = new Date(),
): boolean {
  return (
    invoice.status === InvoiceStatus.SENT && isPastDue(invoice.dueDate, now)
  );
}

// The status to show people. The daily job stores OVERDUE, but a late invoice
// is overdue whether or not the job has run yet, so always display this
// instead of invoice.status.
export function displayStatus(
  invoice: { status: InvoiceStatus; dueDate: Date },
  now: Date = new Date(),
): InvoiceStatus {
  return shouldMarkOverdue(invoice, now)
    ? InvoiceStatus.OVERDUE
    : invoice.status;
}
