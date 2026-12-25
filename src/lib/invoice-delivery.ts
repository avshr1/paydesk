import {
  EmailStatus,
  EmailType,
  InvoiceStatus,
} from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { sendEmail, type SendResult } from "@/lib/email";
import { buildInvoiceEmail } from "@/lib/emails/invoice-email";
import { env } from "@/lib/env";
import { formatCents, MIN_PAYABLE_CENTS } from "@/lib/money";

export type DeliveryResult =
  | { status: "sent" }
  | { status: "not_found" }
  | { status: "failed"; error: string };

const TOO_SMALL = `The total must be at least ${formatCents(MIN_PAYABLE_CENTS)}, the smallest card payment. Edit the draft first.`;

export function publicInvoiceUrl(publicToken: string): string {
  return new URL(`/i/${publicToken}`, env.APP_URL).toString();
}

function findForEmail(userId: string, invoiceId: string) {
  return db.invoice.findFirst({
    where: { id: invoiceId, userId },
    include: {
      client: { select: { name: true, email: true } },
      user: { select: { name: true, email: true } },
    },
  });
}

type InvoiceForEmail = NonNullable<Awaited<ReturnType<typeof findForEmail>>>;

function emailInvoice(invoice: InvoiceForEmail): Promise<SendResult> {
  return sendEmail({
    to: invoice.client.email,
    ...buildInvoiceEmail({
      invoiceNumber: invoice.number,
      senderName: invoice.user.name ?? invoice.user.email,
      clientName: invoice.client.name,
      totalCents: invoice.totalCents,
      currency: invoice.currency,
      dueDate: invoice.dueDate,
      link: publicInvoiceUrl(invoice.publicToken),
    }),
  });
}

function logEntry(invoice: InvoiceForEmail, result: SendResult) {
  return {
    invoiceId: invoice.id,
    type: EmailType.INVOICE,
    to: invoice.client.email,
    ...(result.ok
      ? { status: EmailStatus.SENT, providerId: result.id }
      : { status: EmailStatus.FAILED, error: result.error }),
  };
}

// Emails the client, then marks the invoice SENT. The order matters: if the
// email fails, the invoice stays an editable draft and the user can retry.
export async function deliverInvoice(
  userId: string,
  invoiceId: string,
): Promise<DeliveryResult> {
  const invoice = await findForEmail(userId, invoiceId);
  if (!invoice) return { status: "not_found" };
  if (invoice.status !== InvoiceStatus.DRAFT) {
    return { status: "failed", error: "This invoice has already been sent." };
  }
  if (invoice.totalCents < MIN_PAYABLE_CENTS) {
    return { status: "failed", error: TOO_SMALL };
  }

  const result = await emailInvoice(invoice);
  if (!result.ok) {
    await db.emailLog.create({ data: logEntry(invoice, result) });
    return { status: "failed", error: result.error };
  }

  await db.$transaction([
    db.emailLog.create({ data: logEntry(invoice, result) }),
    db.invoice.updateMany({
      where: { id: invoiceId, userId, status: InvoiceStatus.DRAFT },
      data: { status: InvoiceStatus.SENT, sentAt: new Date() },
    }),
  ]);
  return { status: "sent" };
}

// For freelancers who share the link themselves instead of having Paydesk
// email it. Same rules as sending, and it locks the invoice the same way.
export async function markInvoiceSent(
  userId: string,
  invoiceId: string,
  now: Date = new Date(),
): Promise<DeliveryResult> {
  const invoice = await db.invoice.findFirst({
    where: { id: invoiceId, userId },
    select: { totalCents: true },
  });
  if (!invoice) return { status: "not_found" };
  if (invoice.totalCents < MIN_PAYABLE_CENTS) {
    return { status: "failed", error: TOO_SMALL };
  }

  const { count } = await db.invoice.updateMany({
    where: {
      id: invoiceId,
      userId,
      status: InvoiceStatus.DRAFT,
      // Checked again in case the draft was edited in the meantime.
      totalCents: { gte: MIN_PAYABLE_CENTS },
    },
    data: { status: InvoiceStatus.SENT, sentAt: now },
  });
  return count === 1
    ? { status: "sent" }
    : { status: "failed", error: "This invoice has already been sent." };
}

// Undoes "Mark as sent", so a mistake can be fixed. Refused once any email
// about the invoice reached the client, or a card payment exists: from then
// on it must keep matching what they saw (decisions.md #5). The client link
// stops working until the invoice is sent again.
export async function returnToDraft(
  userId: string,
  invoiceId: string,
): Promise<boolean> {
  const { count } = await db.invoice.updateMany({
    where: {
      id: invoiceId,
      userId,
      status: { in: [InvoiceStatus.SENT, InvoiceStatus.OVERDUE] },
      emailLogs: { none: { status: EmailStatus.SENT } },
      payments: { none: {} },
    },
    data: { status: InvoiceStatus.DRAFT, sentAt: null },
  });
  return count === 1;
}

export const RESEND_WAIT_MINUTES = 5;

// Sends the same email again, for a client who lost it. The invoice itself
// doesn't change: not its status, and not when it was first sent.
export async function resendInvoice(
  userId: string,
  invoiceId: string,
  now: Date = new Date(),
): Promise<DeliveryResult> {
  const invoice = await findForEmail(userId, invoiceId);
  if (!invoice) return { status: "not_found" };
  if (
    invoice.status !== InvoiceStatus.SENT &&
    invoice.status !== InvoiceStatus.OVERDUE
  ) {
    return {
      status: "failed",
      error: "Only unpaid, sent invoices can be resent.",
    };
  }

  // Failed attempts don't count, so a failure can be retried right away.
  const justSent = await db.emailLog.count({
    where: {
      invoiceId,
      status: EmailStatus.SENT,
      createdAt: {
        gt: new Date(now.getTime() - RESEND_WAIT_MINUTES * 60 * 1000),
      },
    },
  });
  if (justSent > 0) {
    return {
      status: "failed",
      error: `This invoice was just emailed. Wait ${RESEND_WAIT_MINUTES} minutes before sending it again.`,
    };
  }

  const result = await emailInvoice(invoice);
  await db.emailLog.create({ data: logEntry(invoice, result) });
  return result.ok
    ? { status: "sent" }
    : { status: "failed", error: result.error };
}
