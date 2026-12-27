import { expect, test } from "@playwright/test";

test("the menu shows which section you're in", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Nav Igator");
  await page.getByLabel("Email").fill(`nav-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("navigate-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const current = page.locator("header [aria-current]");
  await expect(current).toHaveCount(0);

  for (const name of ["Clients", "Invoices", "Settings"]) {
    await page.locator("header").getByRole("link", { name }).click();
    await expect(current).toHaveText([name]);
    await expect(current).toHaveAttribute("aria-current", "page");
  }

  // Pages inside a section keep it highlighted.
  await page.goto("/clients/new");
  await expect(current).toHaveText(["Clients"]);
  await expect(current).toHaveAttribute("aria-current", "true");
});
