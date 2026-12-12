import { expect, test } from "@playwright/test";
import pg from "pg";

// A client paid by bank transfer: the freelancer marks the invoice paid by
// hand, and can undo it.
test("mark an overdue invoice paid by hand, then undo it", async ({ page }) => {
  test.skip(!process.env.DATABASE_URL, "Needs DATABASE_URL to set up data");

  await page.goto("/signup");
  await page.getByLabel("Name").fill("Manny Manual");
  await page.getByLabel("Email").fill(`manual-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("manual-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/clients/new");
  await page.getByLabel("Name").fill("Grace Hopper");
  await page.getByLabel("Email").fill("grace@example.com");
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page).toHaveURL(/\/clients$/);

  await page.goto("/invoices/new");
  await page.getByLabel("Line 1 description").fill("Consulting");
  await page.getByLabel("Line 1 unit price").fill("640");
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);
  const invoicePath = new URL(page.url()).pathname;

  // Sending needs email, which tests don't have: mark it sent and overdue.
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  await db.query(
    `UPDATE "Invoice" SET status = 'OVERDUE', "sentAt" = now(),
       "dueDate" = now() - interval '10 days' WHERE id = $1`,
    [invoicePath.split("/").pop()],
  );
  await db.end();

  page.on("dialog", (dialog) => dialog.accept());
  const status = page.locator("main h1 + span");

  const clientInvoices = () => page.getByRole("region", { name: "Invoices" });

  await page.goto(invoicePath);
  await expect(status).toHaveText("Overdue");

  // Tests have no email key: resending says so and changes nothing.
  if (!process.env.RESEND_API_KEY) {
    await page.getByRole("button", { name: "Resend email" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Email isn't set up yet",
    );
    await expect(status).toHaveText("Overdue");
  }

  // The client's page shows what they owe.
  await page.getByRole("link", { name: "Grace Hopper" }).click();
  await expect(clientInvoices()).toContainText("Owes $640.00 · Paid $0.00");
  await page.goto(invoicePath);

  await page.getByRole("button", { name: "Mark as paid" }).click();
  await expect(status).toHaveText("Paid");
  await expect(page.getByRole("region", { name: "Payments" })).toContainText(
    "$640.00 marked as paid by you on",
  );
  await expect(page.getByRole("button", { name: "Mark as paid" })).toHaveCount(
    0,
  );

  await page.goto("/dashboard");
  await expect(page.getByText("$640.00").first()).toBeVisible();

  await page.goto(invoicePath);
  await page.getByRole("link", { name: "Grace Hopper" }).click();
  await expect(clientInvoices()).toContainText("Owes $0.00 · Paid $640.00");

  // Undo: it was past due, so it goes back to Overdue, not Sent.
  await page.goto(invoicePath);
  await page.getByRole("button", { name: "Mark as unpaid" }).click();
  await expect(status).toHaveText("Overdue");
  await expect(
    page.getByRole("button", { name: "Mark as paid" }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Payments" })).toHaveCount(0);
});
