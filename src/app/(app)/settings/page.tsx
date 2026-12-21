import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/account";
import { requireUserId } from "@/lib/session";
import { DeleteAccountForm } from "./delete-account-form";
import { PasswordForm } from "./password-form";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Settings · Paydesk" };

export default async function SettingsPage({
  searchParams,
}: PageProps<"/settings">) {
  const { password } = await searchParams;
  const account = await getAccount(await requireUserId());
  if (!account) redirect("/login");

  return (
    <div className="flex max-w-md flex-col gap-8">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <section aria-labelledby="profile" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="profile" className="font-medium">
            Profile
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Your name appears on your invoices and emails. You log in as{" "}
            {account.email}.
          </p>
        </div>
        <ProfileForm name={account.name ?? ""} />
      </section>

      <section
        aria-labelledby="password"
        className="flex flex-col gap-4 border-t border-zinc-200 pt-8 dark:border-zinc-800"
      >
        <h2 id="password" className="font-medium">
          Password
        </h2>
        {account.hasPassword ? (
          <>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Changing your password logs out your other devices.
            </p>
            <PasswordForm changed={password === "changed"} />
          </>
        ) : (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            You log in with Google, so there&apos;s no password to change.
          </p>
        )}
      </section>

      <section
        aria-labelledby="delete-account"
        className="flex flex-col gap-4 border-t border-zinc-200 pt-8 dark:border-zinc-800"
      >
        <div className="flex flex-col gap-1">
          <h2 id="delete-account" className="font-medium">
            Delete account
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Deletes your account, clients, invoices, and payment records. The
            invoice links you sent will stop working. This can&apos;t be undone,
            so{" "}
            <a href="/invoices/export" download className="underline">
              download your invoices
            </a>{" "}
            first if you need them.
          </p>
        </div>
        <DeleteAccountForm hasPassword={account.hasPassword} />
      </section>
    </div>
  );
}
