import { expect, test } from "@playwright/test";

test("adding your first client leads straight to their invoice", async ({
  page,
}) => {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Fia First");
  await page.getByLabel("Email").fill(`first-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("first-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.getByRole("link", { name: "New invoice" }).click();
  await page.getByRole("link", { name: "Add a client" }).click();
  await expect(page).toHaveURL(/\/clients\/new\?then=invoice$/);

  // A mistake in the form doesn't lose track of where you were going.
  await page.getByLabel("Name").fill("Grace Hopper");
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page.getByLabel("Email")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await page.getByLabel("Email").fill("grace@example.com");
  await page.getByRole("button", { name: "Add client" }).click();

  await expect(page).toHaveURL(/\/invoices\/new\?client=[^&]+$/);
  await expect(page.getByLabel("Client").locator("option:checked")).toHaveText(
    "Grace Hopper",
  );
});
