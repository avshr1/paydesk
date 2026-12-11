"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { updateName } from "@/lib/account";
import { requireUserId } from "@/lib/session";
import { profileSchema } from "@/lib/validation/account";

export type ProfileFormState = {
  saved?: boolean;
  errors?: { name?: string[] };
  values?: { name: string };
};

export async function saveProfile(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const userId = await requireUserId();
  const values = { name: String(formData.get("name") ?? "") };

  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }

  await updateName(userId, parsed.data.name);
  revalidatePath("/", "layout");
  return { saved: true, values: parsed.data };
}
