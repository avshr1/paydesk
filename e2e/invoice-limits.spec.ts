import { expect, test } from "@playwright/test";

test("an invoice that's too large is explained, not a crash", async ({
  page,
}) => {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Max Limit");
  await page.getByLabel("Email").fill(`limits-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("limits-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/clients/new");
  await page.getByLabel("Name").fill("Grace Hopper");
  await page.getByLabel("Email").fill("grace@example.com");
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page).toHaveURL(/\/clients$/);

  const quantity = page.getByLabel("Line 1 quantity");
  const price = page.getByLabel("Line 1 unit price");
  const save = page.getByRole("button", { name: "Create invoice" });
  const tooLarge = "The total can't be more than $999,999.99";

  // Big enough to overflow the live total while typing.
  await page.goto("/invoices/new");
  await page.getByLabel("Line 1 description").fill("Work");
  await quantity.fill("999999999999");
  await price.fill("999999999999");
  await expect(page.getByText(tooLarge)).toBeVisible();
  await save.click();
  await expect(quantity).toHaveAccessibleDescription(
    "Quantity can't be more than 100,000",
  );
  await expect(price).toHaveAccessibleDescription(
    "Unit price can't be more than $999,999.99",
  );

  // Each number is fine, but not multiplied together.
  await quantity.fill("2");
  await price.fill("600000");
  await save.click();
  await expect(page.getByText(tooLarge).first()).toBeVisible();
  await expect(page).toHaveURL(/\/invoices\/new$/);

  // What was typed is still there, and the largest total allowed saves.
  await expect(page.getByLabel("Line 1 description")).toHaveValue("Work");
  await quantity.fill("1");
  await price.fill("999,999.99");
  await expect(page.getByText(tooLarge)).toHaveCount(0);
  await save.click();
  await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);
  await expect(page.getByText("$999,999.99").first()).toBeVisible();
});
