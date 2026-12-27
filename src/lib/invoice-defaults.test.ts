import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findFirst: vi.fn() }));

vi.mock("@/lib/db", () => ({
  db: { invoice: { findFirst: mocks.findFirst } },
}));

const { getInvoiceDefaults } = await import("@/lib/invoice-defaults");

describe("getInvoiceDefaults", () => {
  beforeEach(() => vi.clearAllMocks());

  it("starts with 14 days and no tax", async () => {
    mocks.findFirst.mockResolvedValue(null);

    expect(await getInvoiceDefaults("user_1", "2026-12-26")).toEqual({
      issueDate: "2026-12-26",
      dueDate: "2027-01-09",
      taxRate: "0",
    });
  });

  it("carries over the user's last tax rate and payment term", async () => {
    mocks.findFirst.mockResolvedValue({
      taxRateBps: 825,
      issueDate: new Date("2026-11-01T00:00:00Z"),
      dueDate: new Date("2026-12-01T00:00:00Z"), // 30 days
    });

    expect(await getInvoiceDefaults("user_1", "2026-12-26")).toEqual({
      issueDate: "2026-12-26",
      dueDate: "2027-01-25",
      taxRate: "8.25",
    });
    expect(mocks.findFirst.mock.calls[0]?.[0]).toMatchObject({
      where: { userId: "user_1" },
      orderBy: { createdAt: "desc" },
    });
  });

  it("keeps invoices due on receipt due on receipt", async () => {
    const day = new Date("2026-11-01T00:00:00Z");
    mocks.findFirst.mockResolvedValue({
      taxRateBps: 0,
      issueDate: day,
      dueDate: day,
    });

    expect(await getInvoiceDefaults("user_1", "2026-12-26")).toMatchObject({
      dueDate: "2026-12-26",
    });
  });
});
