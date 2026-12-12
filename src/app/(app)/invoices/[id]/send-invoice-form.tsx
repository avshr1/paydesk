"use client";

import { useActionState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import type { SendInvoiceState } from "../actions";

export function SendInvoiceForm({
  action,
  clientEmail,
  resend = false,
}: {
  action: (
    state: SendInvoiceState,
    formData: FormData,
  ) => Promise<SendInvoiceState>;
  clientEmail: string;
  // Emailing an invoice that was already sent, so a quieter button.
  resend?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});

  return (
    <form action={formAction} className="flex flex-col items-end gap-2">
      <ConfirmButton
        confirmMessage={
          resend
            ? `Email this invoice to ${clientEmail} again?`
            : `Email this invoice to ${clientEmail}? It can't be edited after it's sent.`
        }
        className={
          resend
            ? "rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-900"
            : "rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        }
      >
        {resend ? "Resend email" : "Send invoice"}
      </ConfirmButton>
      {state.sent && (
        <p
          role="status"
          className="text-sm text-emerald-700 dark:text-emerald-400"
        >
          Email sent.
        </p>
      )}
      {state.error && (
        <p
          role="alert"
          className="max-w-xs text-right text-sm text-red-600 dark:text-red-400"
        >
          {state.error}
        </p>
      )}
    </form>
  );
}
