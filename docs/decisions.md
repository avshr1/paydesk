# Design Decisions

A record of the key technical decisions in Paydesk and why they were made.

## 1. Money is stored as integers

All amounts are stored in cents, tax rates in basis points (825 = 8.25%), and quantities in hundredths (150 = 1.5 hours).
**Why:** JavaScript floats are imprecise (`0.1 + 0.2 = 0.30000000000000004`), which is unacceptable on a financial document.

## 2. The server recalculates every total

The browser shows a live preview, but the server ignores client-sent totals and recalculates from the line items.
**Why:** Anything sent from the browser can be tampered with.

## 3. Stripe webhooks are idempotent

Each processed Stripe event ID is saved in a `StripeEvent` table in the same transaction that marks the invoice paid.
**Why:** Stripe delivers webhooks "at least once," so duplicates must be safely ignored.

## 4. Public invoice links use random tokens

Clients view invoices at `/i/{publicToken}`, a cryptographically random string, instead of the database ID.
**Why:** Links must be impossible to guess, since anyone with the link can view and pay.

## 5. Sent invoices are locked

Only draft invoices can be edited. Clients with invoices are archived, not deleted.
**Why:** Financial records must stay consistent with what the client was emailed.
**Exception:** An invoice marked as sent by hand can go back to draft, as long as Paydesk never emailed the client about it and no card payment exists. If the client pays in full on a payment page they already had open, the invoice still becomes paid.

## 6. JWT sessions

Auth.js uses JWT sessions instead of database sessions.
**Why:** The email/password (Credentials) provider doesn't support database sessions.

## 7. Single Stripe account (for now)

All payments go to one Stripe test account.
**Future:** A production version would use Stripe Connect so each freelancer receives payments directly.

## 8. No Auth.js database adapter

Google sign-ins find or create a `User` row by verified email in the `jwt` callback, instead of using the Prisma adapter and its `Account`/`Session` tables.
**Why:** With JWT sessions (#6) the adapter's tables would go mostly unused.
**Safeguard:** Google login is refused for an email that already has a password account. Sign-up doesn't verify emails yet, so that account could have been created by someone else, who would keep access through the password (account pre-hijacking).

## 9. Test-mode Stripe keys only

Environment validation rejects any Stripe key that isn't `sk_test_…`.
**Why:** This is a portfolio project. Refusing live keys means real money can never move by accident, whatever is configured.

## 10. Emails after payment are sent after the webhook responds

Receipt and "you got paid" emails go out with Next.js `after()`, and only for the event that actually marked the invoice paid.
**Why:** Stripe expects a fast response and retries slow webhooks; a retry is a duplicate event, which sends nothing. The payment is already committed, so a failed email is logged and never undoes it.

## 11. Login throttling is per email

Five failed logins for an email within 15 minutes blocks further attempts for that email until the window passes, whether or not the account exists.
**Why:** It stops password guessing without revealing which emails have accounts.
**Trade-off:** Someone can lock a real user out for up to 15 minutes by guessing wrong. Per-IP limits were left out because serverless IPs and proxies make them unreliable to apply here.

## 12. Manual payments are recorded on the invoice, not as a `Payment`

"Mark as paid" sets the invoice to PAID with `paidAt`; the `Payment` table holds only Stripe charges.
**Why:** No schema change, and `Payment` stays a faithful record of money that moved through Stripe. "Mark as unpaid" is refused once a card payment exists, so a real payment can't be erased.

## 13. Migrations run as part of the Vercel build

`npm run build` runs `prisma migrate deploy` first, but only when `VERCEL=1`.
**Why:** The live database once went weeks without its tables because migrations relied on a manual dashboard setting. Now every deploy applies pending migrations, and a failed migration fails the build, so the previous deploy stays live.

## 14. The live site is smoke-tested after every deploy

A GitHub Actions workflow waits for each pushed commit to be live (the health check reports the deployed commit), then runs read-only checks against production, and repeats daily. The health check queries a real table, not `SELECT 1`.
**Why:** CI tests the code against its own database, so it couldn't see a problem with the production database. These checks would have caught the missing tables on the first deploy.

## 15. Logins can be revoked with a session version

Each login is stamped with the user's `sessionVersion`, and `getLoggedInUser` compares the two on every page, Server Action, and download. Changing a password raises the version, which logs out every other device.
**Why:** With JWT sessions (#6) a login cookie would otherwise stay valid until it expired, even after a password change.
**Trade-off:** One small database query per request, shared across a page load. The proxy still only reads the cookie, since it's just an early redirect.

## 16. The browser tells the server its time zone

A small script stores the browser's time zone in a cookie. The server uses it for "today" on new invoices, for the times it shows, and for which month a payment counts in. Unknown or missing zones fall back to UTC.
**Why:** The server runs in UTC, where it's already tomorrow during a US evening.
**Trade-off:** The first page after signing up is rendered in UTC, because the cookie isn't set yet. Deciding when an invoice is overdue still uses one rule for everyone.

## 17. Deleting an account deletes everything, right away

Settings has a "Delete account" section that asks for the password again (or the email, for Google accounts), then deletes the user, clients, invoices, and payment records in one transaction.
**Why:** People should be able to leave and take their data with them. The invoice export is linked next to it.
**Trade-off:** No undo and no grace period. Stripe keeps its own record of card payments, and a client who already has a payment page open can still pay on Stripe; the webhook logs that payment as having no matching invoice.
