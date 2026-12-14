"use client";

import { useActionState } from "react";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { savePassword, type PasswordFormState } from "./actions";

export function PasswordForm({ changed }: { changed: boolean }) {
  const [state, formAction] = useActionState<PasswordFormState, FormData>(
    savePassword,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormField
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        errors={state.errors?.currentPassword}
      />
      <FormField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        errors={state.errors?.newPassword}
      />
      <FormField
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        errors={state.errors?.confirmPassword}
      />
      <div className="flex items-center gap-3">
        <SubmitButton pendingText="Changing…">Change password</SubmitButton>
        <p
          role="status"
          className="text-sm text-emerald-700 dark:text-emerald-400"
        >
          {changed &&
            !state.errors &&
            "Password changed. Other devices were logged out."}
        </p>
      </div>
    </form>
  );
}
