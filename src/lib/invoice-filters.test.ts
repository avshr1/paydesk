import { describe, expect, it } from "vitest";
import {
  escapeLike,
  filterHref,
  invoiceWhere,
  parseInvoiceFilters,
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
      status: "PAID",
      OR: [
        { number: contains },
        { client: { name: contains } },
        { client: { company: contains } },
      ],
    });
  });

  it("always scopes to the owner", () => {
    expect(invoiceWhere("user_1", {})).toEqual({ userId: "user_1" });
    expect(invoiceWhere("user_1", { status: "SENT" })).toEqual({
      userId: "user_1",
      status: "SENT",
    });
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
