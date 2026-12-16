import type { Metadata } from "next";
import Link from "next/link";
import { listClients } from "@/lib/clients";
import { parseDateOnly, toDateInputValue } from "@/lib/dates";
import { requireUserId } from "@/lib/session";
import { dayInTimeZone } from "@/lib/timezone";
import { getUserTimeZone } from "@/lib/user-timezone";
import { createInvoice } from "../actions";
import { InvoiceForm } from "../invoice-form";

export const metadata: Metadata = { title: "New invoice · Paydesk" };

const DAY_MS = 24 * 60 * 60 * 1000;

export default async function NewInvoicePage({
  searchParams,
}: PageProps<"/invoices/new">) {
  const userId = await requireUserId();
  const [clients, { client: requested }] = await Promise.all([
    listClients(userId),
    searchParams,
  ]);

  // ?client=<id> preselects a client, but only one of this user's active
  // clients: anything else is ignored rather than trusted.
  const preselected =
    clients.find((client) => client.id === requested)?.id ??
    (clients.length === 1 ? clients[0]?.id : undefined) ??
    "";

  if (clients.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-zinc-300 px-6 py-16 text-center dark:border-zinc-700">
        <p className="font-medium">Add a client first</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Every invoice is billed to one of your clients.
        </p>
        <Link href="/clients/new" className="text-sm font-medium underline">
          Add a client
        </Link>
      </div>
    );
  }

  const today = dayInTimeZone(new Date(), await getUserTimeZone());
  const due = new Date(parseDateOnly(today).getTime() + 14 * DAY_MS);
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold">New invoice</h1>
      <InvoiceForm
        action={createInvoice}
        clients={clients.map(({ id, name }) => ({ id, name }))}
        defaultValues={{
          clientId: preselected,
          issueDate: today,
          dueDate: toDateInputValue(due),
          taxRate: "0",
          notes: "",
          lineItems: [],
        }}
        submitLabel="Create invoice"
        cancelHref="/invoices"
      />
    </div>
  );
}
