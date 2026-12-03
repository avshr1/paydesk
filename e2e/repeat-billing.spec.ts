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

test("duplicate an invoice into a new draft", async ({ page }) => {
  await signUpWithTwoClients(page);

  await page.goto("/invoices/new");
  await page.getByLabel("Client").selectOption({ label: "Grace Hopper" });
  await page.getByLabel("Tax rate (%)").fill("8.25");
  await page.getByLabel("Line 1 description").fill("Website design");
  await page.getByLabel("Line 1 quantity").fill("10");
  await page.getByLabel("Line 1 unit price").fill("75");
  await page.getByRole("button", { name: "+ Add line item" }).click();
  await page.getByLabel("Line 2 description").fill("Hosting (annual)");
  await page.getByLabel("Line 2 unit price").fill("120");
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);
  const originalPath = new URL(page.url()).pathname;

  await page.getByRole("button", { name: "Duplicate" }).click();

  // The copy opens for editing, with everything carried over.
  await expect(page).toHaveURL(/\/invoices\/[^/]+\/edit$/);
  expect(new URL(page.url()).pathname).not.toContain(originalPath);
  await expect(
    page.getByRole("heading", { name: "Edit INV-0002" }),
  ).toBeVisible();
  await expect(page.getByLabel("Client")).toHaveValue(
    (await page
      .getByLabel("Client")
      .locator("option", { hasText: "Grace Hopper" })
      .getAttribute("value")) ?? "",
  );
  await expect(page.getByLabel("Line 1 description")).toHaveValue(
    "Website design",
  );
  await expect(page.getByLabel("Line 2 description")).toHaveValue(
    "Hosting (annual)",
  );
  await expect(page.getByLabel("Tax rate (%)")).toHaveValue("8.25");
  await expect(page.getByText("$941.78")).toBeVisible();

  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "INV-0002" })).toBeVisible();
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();

  // The original is untouched.
  await page.goto(originalPath);
  await expect(page.getByRole("heading", { name: "INV-0001" })).toBeVisible();
});
