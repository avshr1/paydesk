"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import {
  formatCents,
  parseHundredths,
  TOTAL_TOO_LARGE,
  totalsWithinLimit,
} from "@/lib/money";
import type {
  InvoiceFormState,
  InvoiceFormValues,
  LineItemValues,
} from "./actions";

type Row = LineItemValues & { key: number };

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 aria-invalid:border-red-500 dark:border-zinc-700 dark:focus:border-zinc-100 dark:focus:ring-zinc-100/10";

let nextKey = 0;
const emptyRow = (): Row => ({
  key: nextKey++,
  description: "",
  quantity: "1",
  unitPrice: "",
});

function FieldError({ id, messages }: { id?: string; messages?: string[] }) {
  if (!messages?.length) return null;
  return (
    <p id={id} className="text-sm text-red-600 dark:text-red-400">
      {messages[0]}
    </p>
  );
}

// Marks a field invalid and links it to its FieldError, so screen readers
// read the message out with the field.
function errorProps(id: string, messages?: string[]) {
  const invalid = Boolean(messages?.length);
  return {
    "aria-invalid": invalid,
    "aria-describedby": invalid ? id : undefined,
  };
}

type InvoiceFormProps = {
  action: (
    state: InvoiceFormState,
    formData: FormData,
  ) => Promise<InvoiceFormState>;
  clients: { id: string; name: string }[];
  defaultValues: InvoiceFormValues;
  submitLabel: string;
  cancelHref: string;
};

export function InvoiceForm({
  action,
  clients,
  defaultValues,
  submitLabel,
  cancelHref,
}: InvoiceFormProps) {
  const [state, formAction] = useActionState(action, {
    values: defaultValues,
  });
  const values = state.values ?? defaultValues;
  const errors = state.errors ?? {};

  // Line items and tax are controlled so the live totals can update as you
  // type, and so they survive a failed submit.
  const [rows, setRows] = useState<Row[]>(() =>
    defaultValues.lineItems.length
      ? defaultValues.lineItems.map((item) => ({ ...item, key: nextKey++ }))
      : [emptyRow()],
  );
  const [taxRate, setTaxRate] = useState(defaultValues.taxRate);

  // Keyboard focus follows the rows: a new line is ready to type in, and
  // removing one moves to its neighbour instead of losing your place.
  const [addedKey, setAddedKey] = useState<number>();
  const descriptions = useRef(new Map<number, HTMLInputElement>());

  const addRow = () => {
    const row = emptyRow();
    setRows((current) => [...current, row]);
    setAddedKey(row.key);
  };

  const removeRow = (index: number) => {
    const neighbour = rows[index + 1] ?? rows[index - 1];
    if (neighbour) descriptions.current.get(neighbour.key)?.focus();
    const removedKey = rows[index]?.key;
    setRows((current) => current.filter((row) => row.key !== removedKey));
  };

  const updateRow = (key: number, field: keyof LineItemValues, value: string) =>
    setRows((current) =>
      current.map((row) =>
        row.key === key ? { ...row, [field]: value } : row,
      ),
    );

  // Preview only. The server recalculates the real totals on save. Null when
  // the total is over the limit.
  const preview = totalsWithinLimit(
    rows.map((row) => ({
      quantityHundredths: parseHundredths(row.quantity) ?? 0,
      unitPriceCents: parseHundredths(row.unitPrice) ?? 0,
    })),
    Math.min(parseHundredths(taxRate) ?? 0, 10_000),
  );

  // The live total knows best whether it's too large, so ignore that message
  // from the last save once the amounts have been fixed.
  const lineItemsError = preview
    ? errors.lineItems?.filter((message) => message !== TOTAL_TOO_LARGE)
    : [TOTAL_TOO_LARGE];

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      {state.message && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {state.message}
        </p>
      )}
      <input
        type="hidden"
        name="lineItems"
        value={JSON.stringify(
          rows.map(({ description, quantity, unitPrice }) => ({
            description,
            quantity,
            unitPrice,
          })),
        )}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5 sm:col-span-3">
          <label htmlFor="clientId" className="text-sm font-medium">
            Client
          </label>
          <select
            id="clientId"
            name="clientId"
            defaultValue={values.clientId}
            {...errorProps("clientId-error", errors.clientId)}
            className={inputClass}
          >
            <option value="">Choose a client…</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
          <FieldError id="clientId-error" messages={errors.clientId} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="issueDate" className="text-sm font-medium">
            Issue date
          </label>
          <input
            id="issueDate"
            name="issueDate"
            type="date"
            defaultValue={values.issueDate}
            {...errorProps("issueDate-error", errors.issueDate)}
            className={inputClass}
          />
          <FieldError id="issueDate-error" messages={errors.issueDate} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="dueDate" className="text-sm font-medium">
            Due date
          </label>
          <input
            id="dueDate"
            name="dueDate"
            type="date"
            defaultValue={values.dueDate}
            {...errorProps("dueDate-error", errors.dueDate)}
            className={inputClass}
          />
          <FieldError id="dueDate-error" messages={errors.dueDate} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="taxRate" className="text-sm font-medium">
            Tax rate (%)
          </label>
          <input
            id="taxRate"
            name="taxRate"
            inputMode="decimal"
            value={taxRate}
            onChange={(event) => setTaxRate(event.target.value)}
            {...errorProps("taxRate-error", errors.taxRate)}
            className={inputClass}
          />
          <FieldError id="taxRate-error" messages={errors.taxRate} />
        </div>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-sm font-medium">Line items</legend>
        <div className="hidden grid-cols-[1fr_6rem_8rem_7rem_2rem] gap-3 text-xs text-zinc-500 sm:grid dark:text-zinc-400">
          <span>Description</span>
          <span>Qty</span>
          <span>Unit price</span>
          <span className="text-right">Amount</span>
        </div>
        {rows.map((row, index) => {
          const error = (field: string) =>
            errors[`lineItems.${index}.${field}`];
          const errorId = (field: string) => `line-${index}-${field}-error`;
          return (
            <div
              key={row.key}
              className="grid grid-cols-[1fr_auto] gap-3 rounded-lg border border-zinc-200 p-3 sm:grid-cols-[1fr_6rem_8rem_7rem_2rem] sm:items-start sm:border-0 sm:p-0 dark:border-zinc-800"
            >
              <div className="col-span-2 sm:col-span-1">
                <input
                  ref={(input) => {
                    const inputs = descriptions.current;
                    if (input) inputs.set(row.key, input);
                    return () => {
                      inputs.delete(row.key);
                    };
                  }}
                  autoFocus={row.key === addedKey}
                  aria-label={`Line ${index + 1} description`}
                  placeholder="Description"
                  value={row.description}
                  onChange={(e) =>
                    updateRow(row.key, "description", e.target.value)
                  }
                  {...errorProps(errorId("description"), error("description"))}
                  className={inputClass}
                />
                <FieldError
                  id={errorId("description")}
                  messages={error("description")}
                />
              </div>
              <div>
                <input
                  aria-label={`Line ${index + 1} quantity`}
                  inputMode="decimal"
                  value={row.quantity}
                  onChange={(e) =>
                    updateRow(row.key, "quantity", e.target.value)
                  }
                  {...errorProps(
                    errorId("quantityHundredths"),
                    error("quantityHundredths"),
                  )}
                  className={inputClass}
                />
                <FieldError
                  id={errorId("quantityHundredths")}
                  messages={error("quantityHundredths")}
                />
              </div>
              <div>
                <input
                  aria-label={`Line ${index + 1} unit price`}
                  inputMode="decimal"
                  placeholder="0.00"
                  value={row.unitPrice}
                  onChange={(e) =>
                    updateRow(row.key, "unitPrice", e.target.value)
                  }
                  {...errorProps(
                    errorId("unitPriceCents"),
                    error("unitPriceCents"),
                  )}
                  className={inputClass}
                />
                <FieldError
                  id={errorId("unitPriceCents")}
                  messages={error("unitPriceCents")}
                />
              </div>
              <span className="self-center text-right text-sm tabular-nums">
                {preview
                  ? formatCents(preview.lineAmountsCents[index] ?? 0)
                  : "—"}
              </span>
              <button
                type="button"
                onClick={() => removeRow(index)}
                disabled={rows.length === 1}
                aria-label={`Remove line ${index + 1}`}
                className="self-center rounded p-1 text-zinc-500 hover:text-red-600 disabled:opacity-30 dark:text-zinc-400"
              >
                ✕
              </button>
            </div>
          );
        })}
        <FieldError messages={lineItemsError} />
        <button
          type="button"
          onClick={addRow}
          className="w-fit text-sm font-medium underline"
        >
          + Add line item
        </button>
      </fieldset>

      <dl className="ml-auto grid w-full max-w-xs grid-cols-2 gap-y-1 text-sm">
        <dt className="text-zinc-600 dark:text-zinc-400">Subtotal</dt>
        <dd className="text-right tabular-nums">
          {preview ? formatCents(preview.subtotalCents) : "—"}
        </dd>
        <dt className="text-zinc-600 dark:text-zinc-400">Tax</dt>
        <dd className="text-right tabular-nums">
          {preview ? formatCents(preview.taxCents) : "—"}
        </dd>
        <dt className="border-t border-zinc-200 pt-2 font-medium dark:border-zinc-800">
          Total
        </dt>
        <dd className="border-t border-zinc-200 pt-2 text-right font-semibold tabular-nums dark:border-zinc-800">
          {preview ? formatCents(preview.totalCents) : "—"}
        </dd>
      </dl>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="notes" className="text-sm font-medium">
          Notes (optional)
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          defaultValue={values.notes}
          placeholder="Payment terms, thank-you note…"
          {...errorProps("notes-error", errors.notes)}
          className={inputClass}
        />
        <FieldError id="notes-error" messages={errors.notes} />
      </div>

      <div className="flex items-center gap-3">
        <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
        <Link
          href={cancelHref}
          className="text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
