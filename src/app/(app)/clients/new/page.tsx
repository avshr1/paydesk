import type { Metadata } from "next";
import { createClient } from "../actions";
import { ClientForm } from "../client-form";

export const metadata: Metadata = { title: "New client · Paydesk" };

export default async function NewClientPage({
  searchParams,
}: PageProps<"/clients/new">) {
  const thenInvoice = (await searchParams).then === "invoice";

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-2xl font-semibold">New client</h1>
      {thenInvoice && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Next, you&apos;ll create their invoice.
        </p>
      )}
      <ClientForm
        action={createClient.bind(null, thenInvoice)}
        submitLabel="Add client"
        cancelHref="/clients"
      />
    </div>
  );
}
