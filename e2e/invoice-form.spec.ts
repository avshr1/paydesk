import { expect, test, type Page } from "@playwright/test";

async function signUpWithClient(page: Page) {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Fay Form");
  await page.getByLabel("Email").fill(`form-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("form-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/clients/new");
  await page.getByLabel("Name").fill("Grace Hopper");
  await page.getByLabel("Email").fill("grace@example.com");
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page).toHaveURL(/\/clients$/);
}

test("adding and removing line items keeps your place", async ({ page }) => {
  await signUpWithClient(page);
  await page.goto("/invoices/new");

  await page.getByLabel("Line 1 description").fill("Design");
  const add = page.getByRole("button", { name: "+ Add line item" });

  // Straight on to typing the new line, no mouse needed.
  await add.press("Enter");
  await expect(page.getByLabel("Line 2 description")).toBeFocused();
  await page.keyboard.type("Hosting");
  await add.press("Enter");
  await expect(page.getByLabel("Line 3 description")).toBeFocused();
  await page.keyboard.type("Support");

  // Removing a line moves to the one that took its place...
  await page.getByRole("button", { name: "Remove line 2" }).press("Enter");
  await expect(page.getByLabel("Line 2 description")).toHaveValue("Support");
  await expect(page.getByLabel("Line 2 description")).toBeFocused();

  // ...or, for the last line, to the one before it.
  await page.getByRole("button", { name: "Remove line 2" }).press("Enter");
  await expect(page.getByLabel("Line 1 description")).toHaveValue("Design");
  await expect(page.getByLabel("Line 1 description")).toBeFocused();
});
