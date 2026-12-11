import { expect, test, type Page } from "@playwright/test";

async function addClientWithInvoice(page: Page, name: string, company: string) {
  await page.goto("/clients/new");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill("client@example.com");
  await page.getByLabel("Company (optional)").fill(company);
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page).toHaveURL(/\/clients$/);

  await page.goto("/invoices/new");
  await page.getByLabel("Client").selectOption({ label: name });
  await page.getByLabel("Line 1 description").fill("Work");
  await page.getByLabel("Line 1 unit price").fill("100");
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);
}

test("search invoices by number, client, or company", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Sera Search");
  await page.getByLabel("Email").fill(`search-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("search-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await addClientWithInvoice(page, "Grace Hopper", "Navy Labs"); // INV-0001
  await addClientWithInvoice(page, "Alan Turing", "Save 50% Ltd"); // INV-0002

  const rows = page.getByRole("main").getByRole("listitem");
  async function search(text: string) {
    await page.getByRole("searchbox", { name: "Search invoices" }).fill(text);
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL((url) => url.searchParams.get("q") === text);
  }

  await page.goto("/invoices");
  await expect(rows).toHaveCount(2);

  await search("grace"); // client name, any case
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("INV-0001");

  await search("0002"); // invoice number
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("INV-0002");

  // Company, and % is a character here, not a wildcard matching everything.
  await search("%");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Alan Turing");

  // The export and the status filters keep the search.
  const href = await page
    .getByRole("link", { name: "Export CSV" })
    .getAttribute("href");
  const csv = await (await page.request.get(href!)).text();
  expect(csv).toContain("INV-0002");
  expect(csv).not.toContain("INV-0001");

  await page.getByRole("link", { name: "Draft", exact: true }).click();
  await expect(page).toHaveURL("/invoices?status=DRAFT&q=%25");
  await expect(rows).toHaveCount(1);

  await page.getByRole("link", { name: "Paid", exact: true }).click();
  await expect(page.getByText("No matching invoices")).toBeVisible();
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL("/invoices");
  await expect(rows).toHaveCount(2);
});
