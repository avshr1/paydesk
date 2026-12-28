"use client";

import { useActionState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import type { SendInvoiceState } from "../actions";

const secondary =
  "rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-900";
const primary =
  "rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300";

// "send" emails a draft, "resend" emails a sent invoice again, and "mark"
// only marks a draft as sent, for sharing the link yourself.
const modes = {
  send: {
    label: "Send invoice",
    confirm: (email: string) =>
      `Email this invoice to ${email}? It can't be edited after it's sent.`,
  },
  resend: {
    label: "Resend email",
    confirm: (email: string) => `Email this invoice to ${email} again?`,
  },
  mark: {
    label: "Mark as sent",
    confirm: () =>
      "Mark this invoice as sent without emailing it? You'll get a link to share with your client. It can't be edited after this.",
  },
};

export function SendInvoiceForm({
  action,
  clientEmail,
  mode = "send",
  isMain = mode === "send",
}: {
  action: (
    state: SendInvoiceState,
    formData: FormData,
  ) => Promise<SendInvoiceState>;
  clientEmail: string;
  mode?: keyof typeof modes;
  // Highlights the button as the main thing to do next.
  isMain?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  const { label, confirm } = modes[mode];

  return (
    <form action={formAction} className="flex flex-col items-end gap-2">
      <ConfirmButton
        confirmMessage={confirm(clientEmail)}
        className={isMain ? primary : secondary}
      >
        {label}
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
