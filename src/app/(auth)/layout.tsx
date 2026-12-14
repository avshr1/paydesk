import Link from "next/link";
import { redirect } from "next/navigation";
import { getLoggedInUser } from "@/lib/session";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  // Logged-in users have no reason to see the login or sign-up pages. Uses
  // the same check as the app, or a revoked login would loop between the two.
  if (await getLoggedInUser()) redirect("/dashboard");

  return (
    <main
      id="main"
      tabIndex={-1}
      className="flex flex-1 flex-col items-center justify-center px-6 py-16 outline-none"
    >
      <Link href="/" className="mb-8 text-lg font-semibold tracking-tight">
        Paydesk
      </Link>
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 p-6 sm:p-8 dark:border-zinc-800">
        {children}
      </div>
    </main>
  );
}
