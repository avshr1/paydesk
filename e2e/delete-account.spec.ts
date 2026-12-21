import { expect, test, type Page } from "@playwright/test";
import pg from "pg";

const PASSWORD = "delete-password-123";

async function signUpWithInvoice(page: Page, email: string) {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Dee Leted");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/clients/new");
  await page.getByLabel("Name").fill("Grace Hopper");
  await page.getByLabel("Email").fill("grace@example.com");
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page).toHaveURL(/\/clients$/);

  await page.goto("/invoices/new");
  await page.getByLabel("Line 1 description").fill("Work");
  await page.getByLabel("Line 1 unit price").fill("100");
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);
  return new URL(page.url()).pathname.split("/").pop()!;
}

test("deleting an account removes everything it owns, and nothing else", async ({
  page,
  browser,
}) => {
  test.skip(!process.env.DATABASE_URL, "Needs DATABASE_URL to set up data");
  const email = `delete-${Date.now()}@paydesk.test`;
  const otherEmail = `keep-${Date.now()}@paydesk.test`;

  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  const otherInvoice = await signUpWithInvoice(other, otherEmail);
  const invoice = await signUpWithInvoice(page, email);

  // Both invoices are paid by card and emailed: the case where the database
  // refuses to delete the invoice on its own.
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  for (const id of [invoice, otherInvoice]) {
    await db.query(
      `UPDATE "Invoice" SET status = 'PAID', "paidAt" = now(), "sentAt" = now() WHERE id = $1`,
      [id],
    );
    await db.query(
      `INSERT INTO "Payment" (id, "invoiceId", "amountCents", "stripeSessionId") VALUES ($1, $2, 10000, $1)`,
      [`pay_${id}`, id],
    );
    await db.query(
      `INSERT INTO "EmailLog" (id, "invoiceId", type, "to", status) VALUES ($1, $2, 'INVOICE', 'grace@example.com', 'SENT')`,
      [`log_${id}`, id],
    );
  }
  const countRows = async (userEmail: string, invoiceId: string) => {
    const { rows } = await db.query(
      `SELECT (SELECT count(*)::int FROM "User" WHERE email = $1) AS users,
              (SELECT count(*)::int FROM "Invoice" WHERE id = $2) AS invoices,
              (SELECT count(*)::int FROM "LineItem" WHERE "invoiceId" = $2) AS items,
              (SELECT count(*)::int FROM "Payment" WHERE "invoiceId" = $2) AS payments,
              (SELECT count(*)::int FROM "EmailLog" WHERE "invoiceId" = $2) AS emails`,
      [userEmail, invoiceId],
    );
    return rows[0];
  };
  const all = (n: number) => ({
    users: n,
    invoices: n,
    items: n,
    payments: n,
    emails: n,
  });
  const { rows } = await db.query(
    `SELECT "publicToken", "userId" FROM "Invoice" WHERE id = $1`,
    [invoice],
  );
  const { publicToken, userId } = rows[0];
  expect((await page.request.get(`/i/${publicToken}`)).status()).toBe(200);

  await page.goto("/settings");
  const confirm = page.getByLabel("Enter your password to confirm");
  const button = page.getByRole("button", {
    name: "Permanently delete account",
  });
  await confirm.fill("not-my-password");
  await button.click();
  await expect(page.getByText("That's not your password.")).toBeVisible();
  expect(await countRows(email, invoice)).toEqual(all(1));

  await confirm.fill(PASSWORD);
  await button.click();
  await expect(page).toHaveURL(/\/login\?deleted=1$/);
  await expect(page.getByText("Your account was deleted.")).toBeVisible();

  expect(await countRows(email, invoice)).toEqual(all(0));
  const clients = await db.query(`SELECT 1 FROM "Client" WHERE "userId" = $1`, [
    userId,
  ]);
  expect(clients.rowCount).toBe(0);
  expect((await page.request.get(`/i/${publicToken}`)).status()).toBe(404);

  // Logged out, and the old password no longer works.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();

  // Someone else's account is untouched.
  expect(await countRows(otherEmail, otherInvoice)).toEqual(all(1));
  await other.goto("/clients");
  await expect(other.getByText("Grace Hopper")).toBeVisible();

  await db.end();
  await otherContext.close();
});
