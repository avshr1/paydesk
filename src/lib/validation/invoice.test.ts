import { describe, expect, it } from "vitest";
import { invoiceSchema } from "@/lib/validation/invoice";

const valid = {
  clientId: "client_123",
  issueDate: "2026-11-01",
  dueDate: "2026-11-15",
  taxRateBps: "8.25",
  notes: "",
  lineItems: [
    {
      description: "Design work",
      quantityHundredths: "1.5",
      unitPriceCents: "80",
    },
    {
      description: "Hosting",
      quantityHundredths: "1",
      unitPriceCents: "1,200.00",
    },
  ],
};

function firstError(input: unknown) {
  const result = invoiceSchema.safeParse(input);
  return result.success ? null : result.error.issues[0];
}

describe("invoiceSchema", () => {
  it("parses typed amounts into integers", () => {
    expect(invoiceSchema.parse(valid)).toEqual({
      clientId: "client_123",
      issueDate: "2026-11-01",
      dueDate: "2026-11-15",
      taxRateBps: 825,
      notes: undefined,
      lineItems: [
        {
          description: "Design work",
          quantityHundredths: 150,
          unitPriceCents: 8000,
        },
        {
          description: "Hosting",
          quantityHundredths: 100,
          unitPriceCents: 120000,
        },
      ],
    });
  });

  it("allows the due date to equal the issue date", () => {
    expect(
      invoiceSchema.safeParse({ ...valid, dueDate: valid.issueDate }).success,
    ).toBe(true);
  });

  it("rejects a due date before the issue date", () => {
    expect(firstError({ ...valid, dueDate: "2026-10-31" })).toMatchObject({
      path: ["dueDate"],
      message: "Due date can't be before the issue date",
    });
  });

  it("reports a bad due date even when other fields also have errors", () => {
    const result = invoiceSchema.safeParse({
      ...valid,
      dueDate: "2026-10-31",
      lineItems: [{ ...valid.lineItems[0], description: "" }],
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      "lineItems.0.description",
      "dueDate",
    ]);
  });

  it("requires at least one line item", () => {
    expect(firstError({ ...valid, lineItems: [] })?.message).toBe(
      "Add at least one line item",
    );
  });

  it("rejects a zero quantity", () => {
    const lineItems = [{ ...valid.lineItems[0], quantityHundredths: "0" }];
    expect(firstError({ ...valid, lineItems })?.message).toBe(
      "Quantity must be more than 0",
    );
  });

  it("rejects a price that isn't a number", () => {
    const lineItems = [{ ...valid.lineItems[0], unitPriceCents: "ten" }];
    expect(firstError({ ...valid, lineItems })?.message).toBe(
      "Unit price must be a number with up to 2 decimals",
    );
  });

  it("rejects a tax rate over 100%", () => {
    expect(firstError({ ...valid, taxRateBps: "100.01" })?.message).toBe(
      "Tax rate can't be more than 100%",
    );
  });

  it("rejects an invalid date", () => {
    expect(firstError({ ...valid, issueDate: "2026-02-30" })?.message).toBe(
      "Enter a valid date",
    );
  });
});

describe("invoiceSchema limits", () => {
  const withLine = (quantity: string, price: string, taxRateBps = "0") => ({
    ...valid,
    taxRateBps,
    lineItems: [
      {
        description: "Work",
        quantityHundredths: quantity,
        unitPriceCents: price,
      },
    ],
  });

  it("allows a total of exactly the limit", () => {
    expect(firstError(withLine("1", "999,999.99"))).toBeNull();
  });

  it("rejects a total over the limit, including through tax", () => {
    const tooLarge = {
      path: ["lineItems"],
      message: "The total can't be more than $999,999.99",
    };
    expect(firstError(withLine("2", "600000"))).toMatchObject(tooLarge);
    expect(firstError(withLine("1", "999,999.99", "1"))).toMatchObject(
      tooLarge,
    );
  });

  it("rejects a huge quantity or price, even when the total is zero", () => {
    expect(firstError(withLine("999999999999", "0"))).toMatchObject({
      path: ["lineItems", 0, "quantityHundredths"],
    });
    expect(firstError(withLine("0.01", "1000000"))).toMatchObject({
      path: ["lineItems", 0, "unitPriceCents"],
    });
  });
});
