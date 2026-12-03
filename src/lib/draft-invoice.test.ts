import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";

const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  create: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: { invoice: { findFirst: mocks.findFirst, create: mocks.create } },
}));

const { createDraftInvoice, duplicateInvoice } =
  await import("@/lib/draft-invoice");

const input = {
  clientId: "client_1",
  issueDate: new Date("2026-12-01T00:00:00Z"),
  dueDate: new Date("2026-12-31T00:00:00Z"),
  notes: null,
  taxRateBps: 825,
  lineItems: [
    { description: "Design", quantityHundredths: 1000, unitPriceCents: 7500 },
    { description: "Hosting", quantityHundredths: 100, unitPriceCents: 12000 },
  ],
};

function numberTaken() {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint", {
    code: "P2002",
    clientVersion: "test",
  });
}

describe("createDraftInvoice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findFirst.mockResolvedValue({ number: "INV-0041" });
    mocks.create.mockResolvedValue({ id: "inv_new" });
  });

  it("numbers the draft after the latest invoice and computes totals", async () => {
    expect(await createDraftInvoice("user_1", input)).toBe("inv_new");

    const data = mocks.create.mock.calls[0]?.[0].data;
    expect(data).toMatchObject({
      number: "INV-0042",
      subtotalCents: 87000,
      taxCents: 7178,
      totalCents: 94178,
    });
    expect(data.lineItems.create[0]).toMatchObject({
      position: 0,
      amountCents: 75000,
    });
  });

  it("retries with a fresh number when two drafts race for one", async () => {
    mocks.findFirst
      .mockResolvedValueOnce({ number: "INV-0041" })
      .mockResolvedValueOnce({ number: "INV-0042" });
    mocks.create
      .mockRejectedValueOnce(numberTaken())
      .mockResolvedValueOnce({ id: "inv_new" });

    expect(await createDraftInvoice("user_1", input)).toBe("inv_new");
    expect(mocks.create.mock.calls[1]?.[0].data.number).toBe("INV-0043");
  });
});

describe("duplicateInvoice", () => {
  const today = new Date("2026-12-03T16:00:00Z");
  const source = {
    clientId: "client_1",
    issueDate: new Date("2026-11-01T00:00:00Z"),
    dueDate: new Date("2026-11-15T00:00:00Z"), // a 14-day term
    notes: "Thanks!",
    taxRateBps: 825,
    client: { archivedAt: null },
    lineItems: input.lineItems.map((item, position) => ({
      ...item,
      position,
      id: `li_${position}`,
    })),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.create.mockResolvedValue({ id: "inv_copy" });
  });

  it("copies into a draft issued today with the same payment term", async () => {
    mocks.findFirst
      .mockResolvedValueOnce(source) // the invoice being copied
      .mockResolvedValueOnce({ number: "INV-0041" }); // the latest number

    expect(await duplicateInvoice("user_1", "inv_1", today)).toEqual({
      status: "created",
      invoiceId: "inv_copy",
    });
    const data = mocks.create.mock.calls[0]?.[0].data;
    expect(data).toMatchObject({
      userId: "user_1",
      clientId: "client_1",
      issueDate: new Date("2026-12-03T00:00:00Z"),
      dueDate: new Date("2026-12-17T00:00:00Z"),
      notes: "Thanks!",
      taxRateBps: 825,
      totalCents: 94178,
    });
    expect(data.lineItems.create).toHaveLength(2);
    expect(data.status).toBeUndefined(); // defaults to DRAFT
  });

  it("only copies the user's own invoices", async () => {
    mocks.findFirst.mockResolvedValueOnce(null);

    expect(await duplicateInvoice("user_1", "inv_1", today)).toEqual({
      status: "not_found",
    });
    expect(mocks.findFirst.mock.calls[0]?.[0].where).toEqual({
      id: "inv_1",
      userId: "user_1",
    });
  });

  it("refuses when the client is archived", async () => {
    mocks.findFirst.mockResolvedValueOnce({
      ...source,
      client: { archivedAt: new Date() },
    });

    expect(await duplicateInvoice("user_1", "inv_1", today)).toEqual({
      status: "client_archived",
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
