import type { InvoiceStatus } from "@/generated/prisma/enums";
import { formatStatus } from "@/lib/invoice-format";
import { displayStatus } from "@/lib/invoice-status";

const styles: Record<InvoiceStatus, string> = {
  DRAFT: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  SENT: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  PAID: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  OVERDUE: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
};

// Takes the invoice, not its stored status, so a late invoice always shows as
// overdue, even before the daily job has updated it.
export function StatusBadge({
  invoice,
}: {
  invoice: { status: InvoiceStatus; dueDate: Date };
}) {
  const status = displayStatus(invoice);
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {formatStatus(status)}
    </span>
  );
}
