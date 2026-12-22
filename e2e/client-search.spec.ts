import { expect, test } from "@playwright/test";

test("search clients by name, company, or email", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Cleo Search");
  await page.getByLabel("Email").fill(`clients-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("search-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // Nothing to search yet, so no search box.
  const box = page.getByRole("searchbox", { name: "Search clients" });
  await page.goto("/clients");
  await expect(page.getByText("No clients yet")).toBeVisible();
  await expect(box).toHaveCount(0);

  for (const [name, company, email] of [
    ["Grace Hopper", "Navy Labs", "grace@example.com"],
    ["Alan Turing", "Save 50% Ltd", "alan@bletchley.example"],
  ] as const) {
    await page.goto("/clients/new");
    await page.getByLabel("Name").fill(name);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Company (optional)").fill(company);
    await page.getByRole("button", { name: "Add client" }).click();
    await expect(page).toHaveURL(/\/clients$/);
  }

  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows).toHaveCount(2);

  for (const [text, match] of [
    ["GRACE", "Grace Hopper"], // name, any case
    ["navy", "Grace Hopper"], // company
    ["bletchley", "Alan Turing"], // email
    ["%", "Alan Turing"], // a character, not a match-everything wildcard
  ] as const) {
    await box.fill(text);
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL((url) => url.searchParams.get("q") === text);
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText(match);
  }

  await box.fill("nobody");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No matching clients")).toBeVisible();
  await page.getByRole("link", { name: "Clear search" }).click();
  await expect(page).toHaveURL(/\/clients$/);
  await expect(rows).toHaveCount(2);
});
