import { describe, expect, it } from "vitest";
import {
  escapeLike,
  filterHref,
  invoiceWhere,
  parseInvoiceFilters,
  statusWhere,
} from "@/lib/invoice-filters";

describe("parseInvoiceFilters", () => {
  it("accepts a known status", () => {
    expect(parseInvoiceFilters({ status: "PAID" })).toEqual({ status: "PAID" });
  });

  it.each([undefined, null, "", "paid", "DELETED", ["PAID", "SENT"]])(
    "ignores %j",
    (status) => {
      expect(parseInvoiceFilters({ status })).toEqual({});
    },
  );
});

describe("parseInvoiceFilters search", () => {
  it("trims the search and ignores a blank one", () => {
    expect(parseInvoiceFilters({ q: "  grace " })).toEqual({ query: "grace" });
    expect(parseInvoiceFilters({ q: "   " })).toEqual({});
    expect(parseInvoiceFilters({ q: ["a", "b"] })).toEqual({});
  });

  it("caps very long searches", () => {
    expect(parseInvoiceFilters({ q: "x".repeat(500) }).query).toHaveLength(100);
  });
});

describe("escapeLike", () => {
  it("escapes SQL wildcards and the escape character", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
    expect(escapeLike("INV-0001")).toBe("INV-0001");
  });
});

describe("invoiceWhere", () => {
  it("searches number, client name, and company within the owner's invoices", () => {
    const contains = { contains: "navy", mode: "insensitive" };

    expect(invoiceWhere("user_1", { status: "PAID", query: "navy" })).toEqual({
      userId: "user_1",
      AND: { status: "PAID" },
      OR: [
        { number: contains },
        { client: { name: contains } },
        { client: { company: contains } },
      ],
    });
  });

  it("always scopes to the owner", () => {
    expect(invoiceWhere("user_1", {})).toEqual({ userId: "user_1" });
    expect(invoiceWhere("user_1", { status: "OVERDUE" })).toMatchObject({
      userId: "user_1",
    });
  });
});

describe("statusWhere", () => {
  const now = new Date("2026-12-13T12:00:00Z");
  const cutoff = new Date("2026-12-12T12:00:00Z");

  it("counts late sent invoices as overdue, not sent", () => {
    expect(statusWhere("OVERDUE", now)).toEqual({
      OR: [{ status: "OVERDUE" }, { status: "SENT", dueDate: { lte: cutoff } }],
    });
    expect(statusWhere("SENT", now)).toEqual({
      status: "SENT",
      dueDate: { gt: cutoff },
    });
  });

  it("matches other statuses as they are", () => {
    expect(statusWhere("DRAFT", now)).toEqual({ status: "DRAFT" });
    expect(statusWhere("PAID", now)).toEqual({ status: "PAID" });
  });
});

describe("filterHref", () => {
  it("keeps the filters in the link", () => {
    expect(filterHref("/invoices", {})).toBe("/invoices");
    expect(filterHref("/invoices/export", { status: "OVERDUE" })).toBe(
      "/invoices/export?status=OVERDUE",
    );
    expect(filterHref("/invoices", { status: "PAID", query: "a&b" })).toBe(
      "/invoices?status=PAID&q=a%26b",
    );
  });
});

describe("filterHref pages", () => {
  it("adds the page after the filters, and leaves out page 1", () => {
    expect(filterHref("/invoices", { status: "PAID" }, 2)).toBe(
      "/invoices?status=PAID&page=2",
    );
    expect(filterHref("/invoices", { query: "ada" }, 1)).toBe(
      "/invoices?q=ada",
    );
  });
});
