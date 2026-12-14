import { expect, test } from "@playwright/test";
import pg from "pg";

// The daily job stores OVERDUE, but a late invoice must look overdue
// everywhere even when the job hasn't run: here it's still SENT.
test("a late invoice shows as overdue before the daily job runs", async ({
  page,
}) => {
  test.skip(!process.env.DATABASE_URL, "Needs DATABASE_URL to set up data");

  await page.goto("/signup");
  await page.getByLabel("Name").fill("Lara Late");
  await page.getByLabel("Email").fill(`late-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("late-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/clients/new");
  await page.getByLabel("Name").fill("Grace Hopper");
  await page.getByLabel("Email").fill("grace@example.com");
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page).toHaveURL(/\/clients$/);

  // INV-0001 will be late, INV-0002 still on time.
  const ids: string[] = [];
  for (const price of ["300", "50"]) {
    await page.goto("/invoices/new");
    await page.getByLabel("Line 1 description").fill("Work");
    await page.getByLabel("Line 1 unit price").fill(price);
    await page.getByRole("button", { name: "Create invoice" }).click();
    await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);
    ids.push(new URL(page.url()).pathname.split("/").pop()!);
  }
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  await db.query(
    `UPDATE "Invoice" SET status = 'SENT', "sentAt" = now() WHERE id = ANY($1)`,
    [ids],
  );
  await db.query(
    `UPDATE "Invoice" SET "dueDate" = now() - interval '5 days' WHERE id = $1`,
    [ids[0]],
  );
  await db.end();

  const rows = page.getByRole("main").getByRole("listitem");

  await page.goto("/invoices?status=OVERDUE");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(/INV-0001.*Overdue/);

  await page.goto("/invoices?status=SENT");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(/INV-0002.*Sent/);

  const csv = await (
    await page.request.get("/invoices/export?status=OVERDUE")
  ).text();
  expect(csv).toMatch(/INV-0001,.*,OVERDUE,/);
  expect(csv).not.toContain("INV-0002");

  // Its own page, the client's page, and the link the client opens.
  await page.goto(`/invoices/${ids[0]}`);
  await expect(page.locator("main h1 + span")).toHaveText("Overdue");
  const clientLink = await page.locator("main code").textContent();
  await page.getByRole("link", { name: "Grace Hopper" }).click();
  await expect(rows.filter({ hasText: "INV-0001" })).toContainText("Overdue");
  await page.goto(new URL(clientLink!).pathname);
  await expect(page.locator("main h1 + span")).toHaveText("Overdue");

  await page.goto("/dashboard");
  await expect(rows.filter({ hasText: "INV-0001" })).toContainText("Overdue");
});
