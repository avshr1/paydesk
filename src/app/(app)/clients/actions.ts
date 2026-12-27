"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { assertId } from "@/lib/validation/id";
import { clientSchema } from "@/lib/validation/client";

const fields = ["name", "email", "company", "address", "notes"] as const;
type Field = (typeof fields)[number];

export type ClientFormState = {
  errors?: Partial<Record<Field, string[]>>;
  values?: Partial<Record<Field, string>>;
};

function readForm(formData: FormData) {
  return Object.fromEntries(
    fields.map((field) => [field, String(formData.get(field) ?? "")]),
  ) as Record<Field, string>;
}

// `thenInvoice`: the user came here to bill someone, so go straight on to an
// invoice for the new client.
export async function createClient(
  thenInvoice: boolean,
  _prev: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const userId = await requireUserId();
  const values = readForm(formData);

  const parsed = clientSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const client = await db.client.create({
    data: { ...parsed.data, userId },
    select: { id: true },
  });

  revalidatePath("/clients");
  if (thenInvoice === true) redirect(`/invoices/new?client=${client.id}`);
  redirect("/clients");
}

export async function updateClient(
  clientId: string,
  _prev: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  assertId(clientId);
  const userId = await requireUserId();
  const values = readForm(formData);

  const parsed = clientSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }

  // Blank optional fields must be cleared, not skipped.
  const { company = null, address = null, notes = null } = parsed.data;
  const { count } = await db.client.updateMany({
    where: { id: clientId, userId },
    data: { ...parsed.data, company, address, notes },
  });
  if (count === 0) notFound();

  revalidatePath("/clients");
  redirect("/clients");
}

// Clients with invoices are archived instead of deleted, so financial records
// stay complete. See docs/decisions.md #5.
export async function removeClient(clientId: string) {
  assertId(clientId);
  const userId = await requireUserId();

  const client = await db.client.findFirst({
    where: { id: clientId, userId },
    select: { _count: { select: { invoices: true } } },
  });
  if (!client) notFound();

  if (client._count.invoices === 0) {
    await db.client.deleteMany({ where: { id: clientId, userId } });
  } else {
    await db.client.updateMany({
      where: { id: clientId, userId },
      data: { archivedAt: new Date() },
    });
  }

  revalidatePath("/clients");
  redirect("/clients");
}

export async function restoreClient(clientId: string) {
  assertId(clientId);
  const userId = await requireUserId();

  const { count } = await db.client.updateMany({
    where: { id: clientId, userId },
    data: { archivedAt: null },
  });
  if (count === 0) notFound();

  revalidatePath("/clients");
  redirect(`/clients/${clientId}`);
}
