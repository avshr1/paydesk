"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { changePassword, deleteAccount, updateName } from "@/lib/account";
import { WINDOW_MINUTES } from "@/lib/login-throttle";
import { requireUser, requireUserId } from "@/lib/session";
import { changePasswordSchema, profileSchema } from "@/lib/validation/account";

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

export type PasswordFormState = {
  errors?: Partial<
    Record<"currentPassword" | "newPassword" | "confirmPassword", string[]>
  >;
};

export async function savePassword(
  _prev: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  const { id: userId, email } = await requireUser();

  const parsed = changePasswordSchema.safeParse({
    currentPassword: String(formData.get("currentPassword") ?? ""),
    newPassword: String(formData.get("newPassword") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  });
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors };
  }

  const result = await changePassword(
    userId,
    parsed.data.currentPassword,
    parsed.data.newPassword,
  );
  if (result === "changed") {
    // That logged out every device, so log this one back in.
    await signIn("credentials", {
      email,
      password: parsed.data.newPassword,
      redirect: false,
    });
    // Redirect instead of returning: this request still carries the old
    // cookie, so re-rendering the page now would treat us as logged out.
    redirect("/settings?password=changed");
  }

  const messages = {
    wrong_password: "That's not your current password.",
    throttled: `Too many failed attempts. Try again in ${WINDOW_MINUTES} minutes.`,
    no_password: "This account logs in with Google and has no password.",
  };
  return { errors: { currentPassword: [messages[result]] } };
}

export type DeleteAccountFormState = { error?: string };

export async function removeAccount(
  _prev: DeleteAccountFormState,
  formData: FormData,
): Promise<DeleteAccountFormState> {
  const userId = await requireUserId();

  const result = await deleteAccount(
    userId,
    String(formData.get("deleteConfirmation") ?? ""),
  );
  // signOut clears the cookie and redirects, so nothing after it runs.
  if (result === "deleted") await signOut({ redirectTo: "/login?deleted=1" });

  const messages = {
    deleted: undefined,
    wrong_password: "That's not your password.",
    throttled: `Too many failed attempts. Try again in ${WINDOW_MINUTES} minutes.`,
    wrong_email: "That's not the email you log in with.",
  };
  return { error: messages[result] };
}
