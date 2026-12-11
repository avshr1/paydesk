"use client";

import { useActionState } from "react";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { saveProfile, type ProfileFormState } from "./actions";

export function ProfileForm({ name }: { name: string }) {
  const [state, formAction] = useActionState<ProfileFormState, FormData>(
    saveProfile,
    { values: { name } },
  );

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormField
        label="Name"
        name="name"
        autoComplete="name"
        defaultValue={state.values?.name}
        errors={state.errors?.name}
      />
      <div className="flex items-center gap-3">
        <SubmitButton pendingText="Saving…">Save name</SubmitButton>
        <p
          role="status"
          className="text-sm text-emerald-700 dark:text-emerald-400"
        >
          {state.saved && "Name saved."}
        </p>
      </div>
    </form>
  );
}
