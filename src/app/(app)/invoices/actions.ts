"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { parseDateOnly } from "@/lib/dates";
import { createDraftInvoice, duplicateInvoice } from "@/lib/draft-invoice";
import {
  deliverInvoice,
  markInvoiceSent,
  resendInvoice,
  returnToDraft,
} from "@/lib/invoice-delivery";
import { isEditable } from "@/lib/invoice-status";
import { markInvoicePaid, markInvoiceUnpaid } from "@/lib/manual-payment";
import { calculateTotals } from "@/lib/money";
import { requireUserId } from "@/lib/session";
import { dayInTimeZone } from "@/lib/timezone";
import { getUserTimeZone } from "@/lib/user-timezone";
import { assertId } from "@/lib/validation/id";
import { invoiceSchema, type InvoiceInput } from "@/lib/validation/invoice";

export type LineItemValues = {
  description: string;
  quantity: string;
  unitPrice: string;
};

export type InvoiceFormValues = {
  clientId: string;
  issueDate: string;
  dueDate: string;
  taxRate: string;
  notes: string;
  lineItems: LineItemValues[];
};

export type InvoiceFormState = {
  message?: string;
  // Keyed by field path, e.g. "dueDate" or "lineItems.0.unitPriceCents".
  errors?: Record<string, string[]>;
  values?: InvoiceFormValues;
};

function readForm(formData: FormData): InvoiceFormValues {
  let lineItems: LineItemValues[] = [];
  try {
    const parsed: unknown = JSON.parse(String(formData.get("lineItems")));
    if (Array.isArray(parsed)) lineItems = parsed as LineItemValues[];
  } catch {
    // Leave empty; validation reports "Add at least one line item".
  }
  const text = (name: string) => String(formData.get(name) ?? "");
  return {
    clientId: text("clientId"),
    issueDate: text("issueDate"),
    dueDate: text("dueDate"),
    taxRate: text("taxRate"),
    notes: text("notes"),
    lineItems,
  };
}

type Parsed =
  { ok: true; data: InvoiceInput } | { ok: false; state: InvoiceFormState };

async function parseInvoice(
  userId: string,
  values: InvoiceFormValues,
  currentClientId?: string,
): Promise<Parsed> {
  const result = invoiceSchema.safeParse({
    ...values,
    taxRateBps: values.taxRate,
    lineItems: values.lineItems.map((item) => ({
      description: String(item.description ?? ""),
      quantityHundredths: String(item.quantity ?? ""),
      unitPriceCents: String(item.unitPrice ?? ""),
    })),
  });

  if (!result.success) {
    const errors: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".").replace("taxRateBps", "taxRate");
      (errors[key] ??= []).push(issue.message);
    }
    return { ok: false, state: { errors, values } };
  }

  // The client must belong to this user and not be archived, except that a
  // draft can keep the client it already has.
  const { clientId } = result.data;
  const client = await db.client.findFirst({
    where: {
      id: clientId,
      userId,
      ...(clientId !== currentClientId && { archivedAt: null }),
    },
    select: { id: true },
  });
  if (!client) {
    return {
      ok: false,
      state: { errors: { clientId: ["Choose a client"] }, values },
    };
  }

  return { ok: true, data: result.data };
}

// Totals always come from the server, never the browser. See decisions.md #2.
function invoiceData(data: InvoiceInput) {
  const totals = calculateTotals(data.lineItems, data.taxRateBps);
  return {
    clientId: data.clientId,
    issueDate: parseDateOnly(data.issueDate),
    dueDate: parseDateOnly(data.dueDate),
    notes: data.notes ?? null,
    taxRateBps: data.taxRateBps,
    subtotalCents: totals.subtotalCents,
    taxCents: totals.taxCents,
    totalCents: totals.totalCents,
    lineItems: data.lineItems.map((item, position) => ({
      position,
      description: item.description,
      quantityHundredths: item.quantityHundredths,
      unitPriceCents: item.unitPriceCents,
      amountCents: totals.lineAmountsCents[position] ?? 0,
    })),
  };
}

export async function createInvoice(
  _prev: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  const userId = await requireUserId();
  const parsed = await parseInvoice(userId, readForm(formData));
  if (!parsed.ok) return parsed.state;

  const invoiceId = await createDraftInvoice(userId, {
    clientId: parsed.data.clientId,
    issueDate: parseDateOnly(parsed.data.issueDate),
    dueDate: parseDateOnly(parsed.data.dueDate),
    notes: parsed.data.notes ?? null,
    taxRateBps: parsed.data.taxRateBps,
    lineItems: parsed.data.lineItems,
  });

  revalidatePath("/invoices");
  redirect(`/invoices/${invoiceId}`);
}

const LOCKED = "Only draft invoices can be edited.";

// Sent invoices are locked (decisions.md #5). Every write below includes
// status: DRAFT in its filter, so an invoice sent in the meantime can't be
// changed even if this request started before it was sent.
export async function updateInvoice(
  invoiceId: string,
  _prev: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  assertId(invoiceId);
  const userId = await requireUserId();
  const values = readForm(formData);

  const existing = await db.invoice.findFirst({
    where: { id: invoiceId, userId },
    select: { status: true, clientId: true },
  });
  if (!existing) notFound();
  if (!isEditable(existing.status)) return { message: LOCKED, values };

  const parsed = await parseInvoice(userId, values, existing.clientId);
  if (!parsed.ok) return parsed.state;

  const { lineItems, ...data } = invoiceData(parsed.data);
  try {
    await db.invoice.update({
      where: { id: invoiceId, userId, status: InvoiceStatus.DRAFT },
      data: {
        ...data,
        lineItems: { deleteMany: {}, create: lineItems },
      },
    });
  } catch (error) {
    // P2025: no draft matched, so it was sent or deleted in the meantime.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return { message: LOCKED, values };
    }
    throw error;
  }

  revalidatePath("/invoices");
  redirect(`/invoices/${invoiceId}`);
}

export async function deleteInvoice(invoiceId: string) {
  assertId(invoiceId);
  const userId = await requireUserId();

  const { count } = await db.invoice.deleteMany({
    where: {
      id: invoiceId,
      userId,
      status: InvoiceStatus.DRAFT,
      payments: { none: {} }, // payment records are never deleted
    },
  });
  if (count === 0) notFound();

  revalidatePath("/invoices");
  redirect("/invoices");
}

export type SendInvoiceState = { error?: string; sent?: boolean };

export async function sendInvoice(
  invoiceId: string,
): Promise<SendInvoiceState> {
  assertId(invoiceId);
  const userId = await requireUserId();

  const result = await deliverInvoice(userId, invoiceId);
  if (result.status === "not_found") notFound();

  // A failed attempt is logged too, so refresh the page either way.
  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath("/invoices");
  return result.status === "failed" ? { error: result.error } : {};
}

// No email: the freelancer shares the client link themselves.
export async function markSent(invoiceId: string): Promise<SendInvoiceState> {
  assertId(invoiceId);
  const userId = await requireUserId();

  const result = await markInvoiceSent(userId, invoiceId);
  if (result.status === "not_found") notFound();

  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath("/invoices");
  revalidatePath("/dashboard");
  return result.status === "failed" ? { error: result.error } : {};
}

// Undoes markSent, as long as the client was never emailed.
export async function backToDraft(invoiceId: string) {
  assertId(invoiceId);
  const userId = await requireUserId();

  // The page hides the button when this isn't allowed. If the client was
  // emailed after the page loaded, nothing changes and the refresh shows why.
  await returnToDraft(userId, invoiceId);

  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath("/invoices");
  revalidatePath("/dashboard");
}

// Payments received outside Paydesk (bank transfer, check, cash).
export async function markPaid(invoiceId: string) {
  assertId(invoiceId);
  const userId = await requireUserId();

  if (!(await markInvoicePaid(userId, invoiceId))) notFound();

  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath("/invoices");
  revalidatePath("/dashboard");
}

export async function markUnpaid(invoiceId: string) {
  assertId(invoiceId);
  const userId = await requireUserId();

  // The page hides this when a card payment exists; "has_card_payment" is a
  // no-op in case it's called anyway.
  if ((await markInvoiceUnpaid(userId, invoiceId)) === "not_found") notFound();

  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath("/invoices");
  revalidatePath("/dashboard");
}

// Repeat billing: copies an invoice into a new draft and opens it for edits.
export async function duplicate(invoiceId: string) {
  assertId(invoiceId);
  const userId = await requireUserId();

  const today = dayInTimeZone(new Date(), await getUserTimeZone());
  const result = await duplicateInvoice(userId, invoiceId, today);
  // The page hides the button for archived clients; treat a stray call as
  // not found.
  if (result.status !== "created") notFound();

  revalidatePath("/invoices");
  redirect(`/invoices/${result.invoiceId}/edit`);
}

// Emails a sent invoice again, for a client who lost it.
export async function resendInvoiceEmail(
  invoiceId: string,
): Promise<SendInvoiceState> {
  assertId(invoiceId);
  const userId = await requireUserId();

  const result = await resendInvoice(userId, invoiceId);
  if (result.status === "not_found") notFound();

  revalidatePath(`/invoices/${invoiceId}`); // shows the new email log entry
  return result.status === "failed" ? { error: result.error } : { sent: true };
}
