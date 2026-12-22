import { expect, test } from "@playwright/test";
import pg from "pg";

test("long invoice lists are split into pages", async ({ page }) => {
  test.skip(!process.env.DATABASE_URL, "Needs DATABASE_URL to set up data");

  await page.goto("/signup");
  await page.getByLabel("Name").fill("Pat Pages");
  await page.getByLabel("Email").fill(`pages-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("pages-password-123");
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
  const firstId = new URL(page.url()).pathname.split("/").pop()!;

  // 30 invoices in all, one minute apart, INV-0001 the oldest. Every fifth
  // is PAID, so filtering gives six.
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const { rows: source } = await db.query(
    `SELECT "userId", "clientId", "issueDate", "dueDate" FROM "Invoice" WHERE id = $1`,
    [firstId],
  );
  const { userId, clientId, issueDate, dueDate } = source[0];
  const now = Date.now();
  const createdAt = (n: number) => new Date(now - (31 - n) * 60_000);
  await db.query(`UPDATE "Invoice" SET "createdAt" = $2 WHERE id = $1`, [
    firstId,
    createdAt(1),
  ]);
  for (let n = 2; n <= 30; n++) {
    await db.query(
      `INSERT INTO "Invoice" (id, "userId", "clientId", number, status, "publicToken", "issueDate", "dueDate", "totalCents", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1000, $9, $9)`,
      [
        `${firstId}_${n}`,
        userId,
        clientId,
        `INV-${String(n).padStart(4, "0")}`,
        n % 5 === 0 ? "PAID" : "DRAFT",
        `${firstId}_${n}`.padEnd(43, "x"),
        issueDate,
        dueDate,
        createdAt(n),
      ],
    );
  }
  await db.end();

  const rows = page.getByRole("main").getByRole("listitem");
  const pages = page.getByRole("navigation", { name: "Pages" });

  await page.goto("/invoices");
  await expect(rows).toHaveCount(25);
  await expect(rows.first()).toContainText("INV-0030");
  await expect(rows.last()).toContainText("INV-0006");
  await expect(pages).toContainText("Page 1 of 2 · 30 invoices");
  await expect(pages.getByRole("link", { name: "Previous" })).toHaveCount(0);

  await pages.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/\/invoices\?page=2$/);
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toContainText("INV-0005");
  await expect(rows.last()).toContainText("INV-0001");
  await expect(pages.getByRole("link", { name: "Next" })).toHaveCount(0);

  // A filter starts again at page 1 and fits on it.
  await page.getByRole("link", { name: "Paid", exact: true }).click();
  await expect(page).toHaveURL(/\/invoices\?status=PAID$/);
  await expect(rows).toHaveCount(6);
  await expect(pages).toHaveCount(0);

  // A page past the end shows the last one.
  await page.goto("/invoices?page=7");
  await expect(rows).toHaveCount(5);

  // The export still has every invoice, not just one page.
  const csv = await (await page.request.get("/invoices/export")).text();
  expect(csv.trim().split("\n")).toHaveLength(31);
});
