"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// A header link that stands out while you're in its section, including the
// pages below it: /invoices/123 still highlights Invoices.
export function NavLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isPage = pathname === href;
  const inSection = isPage || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      // "page" is this exact page; "true" is the current section.
      aria-current={isPage ? "page" : inSection ? "true" : undefined}
      className={`text-sm ${
        inSection
          ? "font-medium text-zinc-900 underline decoration-2 underline-offset-8 dark:text-zinc-100"
          : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      }`}
    >
      {children}
    </Link>
  );
}
