"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { FormField } from "@/components/form-field";
import { removeAccount, type DeleteAccountFormState } from "./actions";

function DeleteButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="self-start rounded-lg bg-red-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-60"
    >
      {pending ? "Deleting…" : "Permanently delete account"}
    </button>
  );
}

export function DeleteAccountForm({ hasPassword }: { hasPassword: boolean }) {
  const [state, formAction] = useActionState<DeleteAccountFormState, FormData>(
    removeAccount,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormField
        label={
          hasPassword
            ? "Enter your password to confirm"
            : "Type your email to confirm"
        }
        name="deleteConfirmation"
        type={hasPassword ? "password" : "email"}
        // Never prefilled: confirming should be deliberate.
        autoComplete="off"
        errors={state.error ? [state.error] : undefined}
      />
      <DeleteButton />
    </form>
  );
}
