import { expect, test } from "@playwright/test";

test("an unknown address shows a helpful 404 page", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle("Page not found · Paydesk");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Go to the homepage" }).click();
  await expect(page).toHaveURL("/");
});

test("a bad invoice link keeps its own message for clients", async ({
  page,
}) => {
  await page.goto("/i/not-a-real-link");
  await expect(
    page.getByRole("heading", { name: "Invoice not found" }),
  ).toBeVisible();
});
