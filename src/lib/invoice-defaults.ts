import { db } from "@/lib/db";
import { parseDateOnly, toDateInputValue } from "@/lib/dates";
import { fromHundredths } from "@/lib/money";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_TERM_DAYS = 14;

// Starting values for a new invoice. Most freelancers bill everyone with the
// same tax rate and payment term, so both carry over from their last invoice.
// `today` is the user's calendar day (YYYY-MM-DD).
export async function getInvoiceDefaults(userId: string, today: string) {
  const last = await db.invoice.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { taxRateBps: true, issueDate: true, dueDate: true },
  });

  const termMs = last
    ? last.dueDate.getTime() - last.issueDate.getTime()
    : DEFAULT_TERM_DAYS * DAY_MS;

  return {
    issueDate: today,
    dueDate: toDateInputValue(
      new Date(parseDateOnly(today).getTime() + termMs),
    ),
    taxRate: fromHundredths(last?.taxRateBps ?? 0),
  };
}
