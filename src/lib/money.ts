// All money is integers: amounts in cents, tax rates in basis points
// (825 = 8.25%), and quantities in hundredths (150 = 1.5). See docs/decisions.md.

export type LineItemInput = {
  quantityHundredths: number;
  unitPriceCents: number;
};

export type InvoiceTotals = {
  lineAmountsCents: number[];
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
};

function assertNonNegativeInteger(value: number, name: string) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(
      `${name} must be a non-negative integer, got ${value}`,
    );
  }
}

// Integer division rounded half up, with no floating-point math.
function divideRounded(numerator: number, denominator: number): number {
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

export function lineAmountCents({
  quantityHundredths,
  unitPriceCents,
}: LineItemInput): number {
  assertNonNegativeInteger(quantityHundredths, "quantityHundredths");
  assertNonNegativeInteger(unitPriceCents, "unitPriceCents");
  return divideRounded(quantityHundredths * unitPriceCents, 100);
}

export function calculateTotals(
  lineItems: LineItemInput[],
  taxRateBps: number,
): InvoiceTotals {
  assertNonNegativeInteger(taxRateBps, "taxRateBps");

  const lineAmountsCents = lineItems.map(lineAmountCents);
  const subtotalCents = lineAmountsCents.reduce((sum, cents) => sum + cents, 0);
  const taxCents = divideRounded(subtotalCents * taxRateBps, 10_000);
  const totalCents = subtotalCents + taxCents;

  if (!Number.isSafeInteger(totalCents)) {
    throw new RangeError("Invoice total is too large");
  }

  return { lineAmountsCents, subtotalCents, taxCents, totalCents };
}

// $999,999.99: the most Stripe accepts in one USD card payment, and well
// within what the database's integer columns can hold.
export const MAX_AMOUNT_CENTS = 99_999_999;

// $0.50: the least Stripe accepts. A smaller invoice couldn't be paid online.
export const MIN_PAYABLE_CENTS = 50;

// Like calculateTotals, but null when the total is over the limit. For typed
// input, which can be large enough to make calculateTotals throw.
export function totalsWithinLimit(
  lineItems: LineItemInput[],
  taxRateBps: number,
): InvoiceTotals | null {
  try {
    const totals = calculateTotals(lineItems, taxRateBps);
    return totals.totalCents <= MAX_AMOUNT_CENTS ? totals : null;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

// Parses a user-typed amount like "12", "12.5", or "1,234.56" into an integer
// number of hundredths (cents for money, hundredths for quantities).
export function parseHundredths(input: string): number | null {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(
    input.trim().replaceAll(",", ""),
  );
  if (!match) return null;

  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  return whole * 100 + fraction;
}

export function formatCents(cents: number, currency = "usd"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}

export const TOTAL_TOO_LARGE = `The total can't be more than ${formatCents(MAX_AMOUNT_CENTS)}`;

// The reverse of parseHundredths, for filling in form fields: "12.50" for
// 1250 hundredths, and "12" rather than "12.00".
export function fromHundredths(value: number): string {
  return (value / 100).toFixed(2).replace(/\.00$/, "");
}
