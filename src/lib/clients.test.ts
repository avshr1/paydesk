import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { summarizeClientInvoices } = await import("@/lib/clients");

describe("summarizeClientInvoices", () => {
  it("adds sent and overdue to owed, paid to paid, and skips drafts", () => {
    expect(
      summarizeClientInvoices([
        { status: "SENT", totalCents: 10_000 },
        { status: "OVERDUE", totalCents: 2_500 },
        { status: "PAID", totalCents: 40_000 },
        { status: "DRAFT", totalCents: 99_900 },
      ]),
    ).toEqual({ owedCents: 12_500, paidCents: 40_000 });
  });

  it("is zero for a client with no invoices", () => {
    expect(summarizeClientInvoices([])).toEqual({ owedCents: 0, paidCents: 0 });
  });
});
