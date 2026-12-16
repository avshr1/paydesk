import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { parseDateOnly } from "@/lib/dates";
import {
  generatePublicToken,
  nextInvoiceNumber,
} from "@/lib/invoice-identifiers";
import { calculateTotals } from "@/lib/money";

export type DraftLineItem = {
  description: string;
  quantityHundredths: number;
  unitPriceCents: number;
};

export type DraftInput = {
  clientId: string;
  issueDate: Date;
  dueDate: Date;
  notes: string | null;
  taxRateBps: number;
  lineItems: DraftLineItem[];
};

// Creates a draft with the next invoice number. Totals always come from the
// server (decisions.md #2). Two invoices created at the same moment could
// pick the same number; the unique (userId, number) constraint catches that,
// so it tries again.
export async function createDraftInvoice(
  userId: string,
  input: DraftInput,
): Promise<string> {
  const totals = calculateTotals(input.lineItems, input.taxRateBps);
  const lineItems = input.lineItems.map((item, position) => ({
    position,
    description: item.description,
    quantityHundredths: item.quantityHundredths,
    unitPriceCents: item.unitPriceCents,
    amountCents: totals.lineAmountsCents[position] ?? 0,
  }));

  for (let attempt = 0; attempt < 3; attempt++) {
    const latest = await db.invoice.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { number: true },
    });
    try {
      const invoice = await db.invoice.create({
        data: {
          userId,
          clientId: input.clientId,
          issueDate: input.issueDate,
          dueDate: input.dueDate,
          notes: input.notes,
          taxRateBps: input.taxRateBps,
          subtotalCents: totals.subtotalCents,
          taxCents: totals.taxCents,
          totalCents: totals.totalCents,
          number: nextInvoiceNumber(latest?.number ?? null),
          publicToken: generatePublicToken(),
          lineItems: { create: lineItems },
        },
        select: { id: true },
      });
      return invoice.id;
    } catch (error) {
      const isNumberTaken =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002";
      if (!isNumberTaken) throw error;
    }
  }
  throw new Error("Could not assign an invoice number. Please try again.");
}

const DAY_MS = 24 * 60 * 60 * 1000;

export type DuplicateResult =
  | { status: "created"; invoiceId: string }
  | { status: "not_found" }
  | { status: "client_archived" };

// Copies an invoice into a new draft for repeat billing: same client, line
// items, tax, and notes; issued today, with the same payment term. `today` is
// the user's calendar day (YYYY-MM-DD), which can differ from the server's.
export async function duplicateInvoice(
  userId: string,
  invoiceId: string,
  today: string,
): Promise<DuplicateResult> {
  const source = await db.invoice.findFirst({
    where: { id: invoiceId, userId },
    include: {
      client: { select: { archivedAt: true } },
      lineItems: { orderBy: { position: "asc" } },
    },
  });
  if (!source) return { status: "not_found" };
  if (source.client.archivedAt) return { status: "client_archived" };

  const termDays = Math.round(
    (source.dueDate.getTime() - source.issueDate.getTime()) / DAY_MS,
  );
  const issueDate = parseDateOnly(today);

  const newId = await createDraftInvoice(userId, {
    clientId: source.clientId,
    issueDate,
    dueDate: new Date(issueDate.getTime() + termDays * DAY_MS),
    notes: source.notes,
    taxRateBps: source.taxRateBps,
    lineItems: source.lineItems.map((item) => ({
      description: item.description,
      quantityHundredths: item.quantityHundredths,
      unitPriceCents: item.unitPriceCents,
    })),
  });
  return { status: "created", invoiceId: newId };
}
