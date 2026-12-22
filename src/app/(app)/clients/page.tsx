import type { Metadata } from "next";
import Link from "next/link";
import { SearchForm } from "@/components/search-form";
import {
  countArchivedClients,
  listClients,
  summarizeClientInvoices,
} from "@/lib/clients";
import { formatCents } from "@/lib/money";
import { parseQuery } from "@/lib/search";
import { requireUserId } from "@/lib/session";

export const metadata: Metadata = { title: "Clients · Paydesk" };

// Shown only when something is owed, so settled clients stay quiet.
function OwedAmount({ cents }: { cents: number }) {
  if (cents === 0) return null;
  return <p className="font-medium tabular-nums">Owes {formatCents(cents)}</p>;
}

export default async function ClientsPage({
  searchParams,
}: PageProps<"/clients">) {
  const params = await searchParams;
  const showArchived = params.archived === "1";
  const query = parseQuery(params.q);
  const userId = await requireUserId();
  const [clients, archivedCount] = await Promise.all([
    listClients(userId, { archived: showArchived, query }),
    countArchivedClients(userId),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">
          {showArchived ? "Archived clients" : "Clients"}
        </h1>
        <Link
          href="/clients/new"
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          Add client
        </Link>
      </div>

      {(clients.length > 0 || query) && (
        <SearchForm
          action="/clients"
          query={query}
          label="Search clients"
          placeholder="Search by name, company, or email"
          keep={{ archived: showArchived ? "1" : undefined }}
        />
      )}

      {clients.length === 0 && query ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-zinc-300 px-6 py-16 text-center dark:border-zinc-700">
          <p className="font-medium">No matching clients</p>
          <Link
            href={showArchived ? "/clients?archived=1" : "/clients"}
            className="text-sm font-medium underline"
          >
            Clear search
          </Link>
        </div>
      ) : clients.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-zinc-300 px-6 py-16 text-center dark:border-zinc-700">
          <p className="font-medium">
            {showArchived ? "No archived clients" : "No clients yet"}
          </p>
          {!showArchived && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Add the people and companies you bill.
            </p>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {clients.map((client) => (
            <li key={client.id}>
              <Link
                href={`/clients/${client.id}`}
                className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{client.name}</p>
                  <p className="truncate text-sm text-zinc-600 dark:text-zinc-400">
                    {client.company ? `${client.company} · ` : ""}
                    {client.email}
                  </p>
                </div>
                <div className="shrink-0 text-right text-sm">
                  <OwedAmount
                    cents={summarizeClientInvoices(client.invoices).owedCents}
                  />
                  <p className="text-zinc-500 dark:text-zinc-400">
                    {client._count.invoices}{" "}
                    {client._count.invoices === 1 ? "invoice" : "invoices"}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {(showArchived || archivedCount > 0) && (
        <Link
          href={showArchived ? "/clients" : "/clients?archived=1"}
          className="text-sm text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          {showArchived
            ? "Back to active clients"
            : `View archived clients (${archivedCount})`}
        </Link>
      )}
    </div>
  );
}
