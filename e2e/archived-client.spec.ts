import { expect, test } from "@playwright/test";

test("a draft can still be edited after its client is archived", async ({
  page,
}) => {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Archie Vist");
  await page.getByLabel("Email").fill(`archive-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("archive-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  for (const name of ["Alan Turing", "Grace Hopper"]) {
    await page.goto("/clients/new");
    await page.getByLabel("Name").fill(name);
    await page.getByLabel("Email").fill("client@example.com");
    await page.getByRole("button", { name: "Add client" }).click();
    await expect(page).toHaveURL(/\/clients$/);
  }

  await page.goto("/invoices/new");
  await page.getByLabel("Client").selectOption({ label: "Grace Hopper" });
  await page.getByLabel("Line 1 description").fill("Design");
  await page.getByLabel("Line 1 unit price").fill("100");
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);
  const invoiceUrl = page.url();

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("link", { name: "Grace Hopper" }).click();
  await page.getByRole("button", { name: "Archive client" }).click();
  await expect(page).toHaveURL(/\/clients$/);

  // The draft keeps its client, and saves.
  await page.goto(`${invoiceUrl}/edit`);
  const selected = page.getByLabel("Client").locator("option:checked");
  await expect(selected).toHaveText("Grace Hopper (archived)");
  await page.getByLabel("Line 1 unit price").fill("150");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(invoiceUrl);
  await expect(page.getByRole("main")).toContainText("Grace Hopper");
  await expect(page.getByRole("main")).toContainText("$150.00");

  // It can't be chosen for anything else.
  await page.goto("/invoices/new");
  await expect(page.getByLabel("Client")).not.toContainText("Grace Hopper");
});
