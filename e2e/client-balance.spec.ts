import { expect, test } from "@playwright/test";
import pg from "pg";

test("the client list shows what each client owes", async ({ page }) => {
  test.skip(!process.env.DATABASE_URL, "Needs DATABASE_URL to set up data");

  await page.goto("/signup");
  await page.getByLabel("Name").fill("Bea Balance");
  await page.getByLabel("Email").fill(`balance-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("balance-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  for (const name of ["Ada Lovelace", "Grace Hopper"]) {
    await page.goto("/clients/new");
    await page.getByLabel("Name").fill(name);
    await page.getByLabel("Email").fill("client@example.com");
    await page.getByRole("button", { name: "Add client" }).click();
    await expect(page).toHaveURL(/\/clients$/);
  }

  // Grace: one sent, one overdue, one paid, one draft. Only the first two
  // count. Ada has nothing, so shows no amount.
  const ids: string[] = [];
  for (const price of ["300", "50", "1000", "7"]) {
    await page.goto("/invoices/new");
    await page.getByLabel("Client").selectOption({ label: "Grace Hopper" });
    await page.getByLabel("Line 1 description").fill("Work");
    await page.getByLabel("Line 1 unit price").fill(price);
    await page.getByRole("button", { name: "Create invoice" }).click();
    await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);
    ids.push(new URL(page.url()).pathname.split("/").pop()!);
  }
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  for (const [id, status] of [
    [ids[0], "SENT"],
    [ids[1], "OVERDUE"],
    [ids[2], "PAID"],
  ]) {
    await db.query(`UPDATE "Invoice" SET status = $2 WHERE id = $1`, [
      id,
      status,
    ]);
  }
  await db.end();

  await page.goto("/clients");
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows.filter({ hasText: "Grace Hopper" })).toContainText(
    "Owes $350.00",
  );
  await expect(rows.filter({ hasText: "Grace Hopper" })).toContainText(
    "4 invoices",
  );
  await expect(rows.filter({ hasText: "Ada Lovelace" })).not.toContainText(
    "Owes",
  );
});
