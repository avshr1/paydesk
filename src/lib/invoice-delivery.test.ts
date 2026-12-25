import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  logCreate: vi.fn((args: unknown) => args),
  logCount: vi.fn(),
  updateMany: vi.fn((args: unknown) => args),
  transaction: vi.fn(async (ops: unknown[]) => ops),
  sendEmail: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    invoice: { findFirst: mocks.findFirst, updateMany: mocks.updateMany },
    emailLog: { create: mocks.logCreate, count: mocks.logCount },
    $transaction: mocks.transaction,
  },
}));
vi.mock("@/lib/email", () => ({ sendEmail: mocks.sendEmail }));

const {
  deliverInvoice,
  markInvoiceSent,
  publicInvoiceUrl,
  resendInvoice,
  returnToDraft,
} = await import("@/lib/invoice-delivery");

const draft = {
  number: "INV-0001",
  status: "DRAFT",
  publicToken: "tok_123",
  totalCents: 94178,
  currency: "usd",
  dueDate: new Date("2026-11-30T00:00:00Z"),
  client: { name: "Grace Hopper", email: "grace@example.com" },
  user: { name: "Ada Lovelace", email: "ada@example.com" },
};

describe("deliverInvoice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findFirst.mockResolvedValue(draft);
  });

  it("only looks up invoices owned by the user", async () => {
    mocks.findFirst.mockResolvedValue(null);

    expect(await deliverInvoice("user_1", "inv_1")).toEqual({
      status: "not_found",
    });
    expect(mocks.findFirst.mock.calls[0]?.[0].where).toEqual({
      id: "inv_1",
      userId: "user_1",
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("emails the client, logs it, and marks the invoice sent", async () => {
    mocks.sendEmail.mockResolvedValue({ ok: true, id: "email_1" });

    expect(await deliverInvoice("user_1", "inv_1")).toEqual({ status: "sent" });

    const message = mocks.sendEmail.mock.calls[0]?.[0];
    expect(message.to).toBe("grace@example.com");
    expect(message.text).toContain(publicInvoiceUrl("tok_123"));
    expect(mocks.logCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        status: "SENT",
        providerId: "email_1",
        to: "grace@example.com",
      }),
    });
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: "inv_1", userId: "user_1", status: "DRAFT" },
      data: { status: "SENT", sentAt: expect.any(Date) },
    });
  });

  it.each([0, 49])("won't send an invoice for %i cents", async (cents) => {
    mocks.findFirst.mockResolvedValue({ ...draft, totalCents: cents });

    expect(await deliverInvoice("user_1", "inv_1")).toMatchObject({
      status: "failed",
      error: expect.stringContaining("at least $0.50"),
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("keeps the invoice a draft and logs the error when email fails", async () => {
    mocks.sendEmail.mockResolvedValue({ ok: false, error: "Service down" });

    expect(await deliverInvoice("user_1", "inv_1")).toEqual({
      status: "failed",
      error: "Service down",
    });
    expect(mocks.logCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        status: "FAILED",
        error: "Service down",
      }),
    });
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("won't email an invoice that was already sent", async () => {
    mocks.findFirst.mockResolvedValue({ ...draft, status: "SENT" });

    expect(await deliverInvoice("user_1", "inv_1")).toEqual({
      status: "failed",
      error: "This invoice has already been sent.",
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});

describe("resendInvoice", () => {
  const now = new Date("2026-12-12T12:00:00Z");

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findFirst.mockResolvedValue({
      ...draft,
      id: "inv_1",
      status: "SENT",
    });
    mocks.logCount.mockResolvedValue(0);
    mocks.sendEmail.mockResolvedValue({ ok: true, id: "email_2" });
  });

  it.each(["SENT", "OVERDUE"])(
    "emails a %s invoice again without changing it",
    async (status) => {
      mocks.findFirst.mockResolvedValue({ ...draft, id: "inv_1", status });

      expect(await resendInvoice("user_1", "inv_1", now)).toEqual({
        status: "sent",
      });
      expect(mocks.sendEmail).toHaveBeenCalledOnce();
      expect(mocks.logCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          invoiceId: "inv_1",
          status: "SENT",
          providerId: "email_2",
        }),
      });
      expect(mocks.updateMany).not.toHaveBeenCalled();
    },
  );

  it.each(["DRAFT", "PAID"])("refuses a %s invoice", async (status) => {
    mocks.findFirst.mockResolvedValue({ ...draft, id: "inv_1", status });

    expect(await resendInvoice("user_1", "inv_1", now)).toMatchObject({
      status: "failed",
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("waits 5 minutes after the last successful email", async () => {
    mocks.logCount.mockResolvedValue(1);

    expect(await resendInvoice("user_1", "inv_1", now)).toMatchObject({
      status: "failed",
      error: expect.stringContaining("just emailed"),
    });
    expect(mocks.logCount).toHaveBeenCalledWith({
      where: {
        invoiceId: "inv_1",
        status: "SENT",
        createdAt: { gt: new Date("2026-12-12T11:55:00Z") },
      },
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("logs a failure and reports why", async () => {
    mocks.sendEmail.mockResolvedValue({ ok: false, error: "Service down" });

    expect(await resendInvoice("user_1", "inv_1", now)).toEqual({
      status: "failed",
      error: "Service down",
    });
    expect(mocks.logCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: "FAILED" }),
    });
  });
});

describe("markInvoiceSent", () => {
  const now = new Date("2026-12-24T12:00:00Z");

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findFirst.mockResolvedValue({ totalCents: 94178 });
    mocks.updateMany.mockResolvedValue({ count: 1 } as never);
  });

  it("marks the user's own draft sent without emailing anyone", async () => {
    expect(await markInvoiceSent("user_1", "inv_1", now)).toEqual({
      status: "sent",
    });
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: {
        id: "inv_1",
        userId: "user_1",
        status: "DRAFT",
        totalCents: { gte: 50 },
      },
      data: { status: "SENT", sentAt: now },
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.logCreate).not.toHaveBeenCalled();
  });

  it("reports an invoice that isn't a draft any more", async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 } as never);

    expect(await markInvoiceSent("user_1", "inv_1", now)).toEqual({
      status: "failed",
      error: "This invoice has already been sent.",
    });
  });

  it("refuses a total too small to pay, and unknown invoices", async () => {
    mocks.findFirst.mockResolvedValue({ totalCents: 0 });
    expect(await markInvoiceSent("user_1", "inv_1", now)).toMatchObject({
      status: "failed",
    });

    mocks.findFirst.mockResolvedValue(null);
    expect(await markInvoiceSent("user_1", "inv_1", now)).toEqual({
      status: "not_found",
    });
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });
});

describe("returnToDraft", () => {
  beforeEach(() => vi.clearAllMocks());

  it("only touches the user's unpaid invoice that nobody was emailed", async () => {
    mocks.updateMany.mockResolvedValue({ count: 1 } as never);

    expect(await returnToDraft("user_1", "inv_1")).toBe(true);
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: {
        id: "inv_1",
        userId: "user_1",
        status: { in: ["SENT", "OVERDUE"] },
        emailLogs: { none: { status: "SENT" } },
        payments: { none: {} },
      },
      data: { status: "DRAFT", sentAt: null },
    });
  });

  it("reports when nothing matched", async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 } as never);

    expect(await returnToDraft("user_1", "inv_1")).toBe(false);
  });
});
