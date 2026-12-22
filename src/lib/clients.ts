import { db } from "@/lib/db";
import { containsText } from "@/lib/search";

// Every query is scoped to the owner, so one user can never read or change
// another user's clients, even by guessing an ID.

export function listClients(
  userId: string,
  { archived = false, query }: { archived?: boolean; query?: string } = {},
) {
  const contains = query && containsText(query);
  return db.client.findMany({
    where: {
      userId,
      archivedAt: archived ? { not: null } : null,
      ...(contains && {
        OR: [{ name: contains }, { company: contains }, { email: contains }],
      }),
    },
    orderBy: { name: "asc" },
    include: {
      _count: { select: { invoices: true } },
      // Only the unpaid ones, to show what each client owes.
      invoices: {
        where: { status: { in: ["SENT", "OVERDUE"] } },
        select: { status: true, totalCents: true },
      },
    },
  });
}

export function getClient(userId: string, clientId: string) {
  return db.client.findFirst({ where: { id: clientId, userId } });
}

export function countArchivedClients(userId: string) {
  return db.client.count({ where: { userId, archivedAt: { not: null } } });
}

export function listClientInvoices(userId: string, clientId: string) {
  return db.invoice.findMany({
    where: { userId, clientId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      number: true,
      status: true,
      totalCents: true,
      currency: true,
      dueDate: true,
    },
  });
}

// What this client still owes (sent and overdue) and has paid. Drafts
// haven't been billed, so they count toward neither.
export function summarizeClientInvoices(
  invoices: { status: string; totalCents: number }[],
) {
  let owedCents = 0;
  let paidCents = 0;
  for (const invoice of invoices) {
    if (invoice.status === "SENT" || invoice.status === "OVERDUE") {
      owedCents += invoice.totalCents;
    } else if (invoice.status === "PAID") {
      paidCents += invoice.totalCents;
    }
  }
  return { owedCents, paidCents };
}
