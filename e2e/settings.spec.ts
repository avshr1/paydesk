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

test("change your password in settings", async ({ page }) => {
  const email = await signUp(page);
  const newPassword = "a-brand-new-password-456";

  async function change(current: string, next: string, confirm = next) {
    await page.getByLabel("Current password").fill(current);
    await page.getByLabel("New password", { exact: true }).fill(next);
    await page.getByLabel("Confirm new password").fill(confirm);
    await page.getByRole("button", { name: "Change password" }).click();
  }

  await page.goto("/settings");
  await change("not-my-password", newPassword);
  await expect(
    page.getByText("That's not your current password."),
  ).toBeVisible();
  await change(PASSWORD, newPassword, "something-else");
  await expect(page.getByText("Passwords don't match")).toBeVisible();
  await change(PASSWORD, newPassword);
  await expect(
    page.getByText("Password changed.", { exact: false }),
  ).toBeVisible();

  // Let background requests finish first: a late response refreshes the
  // session cookie and would log the user back in.
  await page.waitForLoadState("networkidle");
  await page.context().clearCookies();

  async function logIn(password: string) {
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
  }
  await logIn(PASSWORD);
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  await logIn(newPassword);
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("changing your password logs out your other devices", async ({
  page,
  browser,
}) => {
  const email = await signUp(page);

  const laptop = await browser.newContext();
  const other = await laptop.newPage();
  await other.goto("/login");
  await other.getByLabel("Email").fill(email);
  await other.getByLabel("Password").fill(PASSWORD);
  await other.getByRole("button", { name: "Log in" }).click();
  await expect(other).toHaveURL(/\/dashboard$/);
  await other.waitForLoadState("networkidle");

  await page.goto("/settings");
  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByLabel("New password", { exact: true }).fill("new-pass-789");
  await page.getByLabel("Confirm new password").fill("new-pass-789");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Other devices were logged out.")).toBeVisible();

  // This device stays logged in.
  await page.goto("/clients");
  await expect(page.getByRole("heading", { name: "Clients" })).toBeVisible();

  // The other one is out: pages go to login (without looping) and downloads
  // are refused.
  await other.goto("/clients");
  await expect(other).toHaveURL(/\/login$/);
  await expect(other.getByRole("button", { name: "Log in" })).toBeVisible();
  expect((await other.request.get("/invoices/export")).status()).toBe(404);
  await laptop.close();
});
