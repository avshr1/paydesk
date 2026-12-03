import { expect, test, type Page } from "@playwright/test";

async function signUpWithTwoClients(page: Page) {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Rhea Repeat");
  await page.getByLabel("Email").fill(`repeat-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("repeat-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  for (const [name, email] of [
    ["Alan Turing", "alan@example.com"],
    ["Grace Hopper", "grace@example.com"],
  ]) {
    await page.goto("/clients/new");
    await page.getByLabel("Name").fill(name!);
    await page.getByLabel("Email").fill(email!);
    await page.getByRole("button", { name: "Add client" }).click();
    await expect(page).toHaveURL(/\/clients$/);
  }
}

test("start a new invoice from a client's page", async ({ page }) => {
  await signUpWithTwoClients(page);

  await page.getByRole("link", { name: /Grace Hopper/ }).click();
  await expect(page).toHaveURL(/\/clients\/[^/]+$/);
  const graceId = new URL(page.url()).pathname.split("/").pop();

  await page.getByRole("link", { name: "New invoice" }).click();
  await expect(page).toHaveURL(`/invoices/new?client=${graceId}`);
  await expect(page.getByLabel("Client")).toHaveValue(graceId!);

  // An ID that isn't one of this user's clients is ignored.
  await page.goto("/invoices/new?client=someone-elses-client");
  await expect(page.getByLabel("Client")).toHaveValue("");
});
