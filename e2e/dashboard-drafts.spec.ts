import { expect, test } from "@playwright/test";

test("the dashboard points out drafts that haven't been sent", async ({
  page,
}) => {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Dora Draft");
  await page.getByLabel("Email").fill(`drafts-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("drafts-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/clients/new");
  await page.getByLabel("Name").fill("Grace Hopper");
  await page.getByLabel("Email").fill("grace@example.com");
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page).toHaveURL(/\/clients$/);

  await page.goto("/invoices/new");
  await page.getByLabel("Line 1 description").fill("Design");
  await page.getByLabel("Line 1 unit price").fill("100");
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);
  const invoiceUrl = page.url();

  await page.goto("/dashboard");
  await expect(page.getByText("1 draft hasn't been sent yet.")).toBeVisible();
  await page.getByRole("link", { name: "View drafts" }).click();
  await expect(page).toHaveURL(/\/invoices\?status=DRAFT$/);
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);

  // Once it's sent, the reminder goes away.
  await page.goto(invoiceUrl);
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Mark as sent" }).click();
  await expect(page.locator("main h1 + span")).toHaveText("Sent");
  await page.goto("/dashboard");
  await expect(page.getByText("Outstanding")).toBeVisible();
  await expect(page.getByRole("link", { name: "View drafts" })).toHaveCount(0);
});
