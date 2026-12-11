import { describe, expect, it } from "vitest";
import {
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

describe("invoiceWhere", () => {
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
  });
});
