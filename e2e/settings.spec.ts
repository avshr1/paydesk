import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "settings-password-123";

async function signUp(page: Page) {
  const email = `settings-${Date.now()}@paydesk.test`;
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Old Name");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  return email;
}

test("change your name in settings", async ({ page }) => {
  await signUp(page);

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Name").fill("  ");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Name is required")).toBeVisible();

  await page.getByLabel("Name").fill("Nora Newname");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Name saved.")).toBeVisible();

  // Same session, no new login: the dashboard already uses the new name.
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Welcome, Nora" }),
  ).toBeVisible();
});
