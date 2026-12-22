import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found · Paydesk" };

// For addresses that don't match any page. Clients, invoices, and public
// invoice links have their own, more specific versions.
export default function NotFound() {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-3 px-6 py-24 text-center outline-none"
    >
      <h1 className="text-lg font-semibold">Page not found</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        There&apos;s nothing at this address. Check the link for typos.
      </p>
      <Link href="/" className="text-sm font-medium underline">
        Go to the homepage
      </Link>
    </main>
  );
}
