import { expect, test } from "@playwright/test";
import { dayInTimeZone } from "../src/lib/timezone";

// These zones are 25 hours apart, so whenever this runs, at least one of them
// is on a different day from UTC, the server's clock.
for (const timezoneId of ["Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
  test.describe(timezoneId, () => {
    test.use({ timezoneId });

    test("new and duplicated invoices are dated the user's today", async ({
      page,
    }) => {
      const today = () => dayInTimeZone(new Date(), timezoneId);

      await page.goto("/signup");
      await page.getByLabel("Name").fill("Tia Timezone");
      await page
        .getByLabel("Email")
        .fill(`tz-${Date.now()}-${timezoneId.slice(8, 12)}@paydesk.test`);
      await page.getByLabel("Password").fill("timezone-password-123");
      await page.getByRole("button", { name: "Create account" }).click();
      await expect(page).toHaveURL(/\/dashboard$/);

      await page.goto("/clients/new");
      await page.getByLabel("Name").fill("Grace Hopper");
      await page.getByLabel("Email").fill("grace@example.com");
      await page.getByRole("button", { name: "Add client" }).click();
      await expect(page).toHaveURL(/\/clients$/);

      await page.goto("/invoices/new");
      await expect(page.getByLabel("Issue date")).toHaveValue(today());
      await page.getByLabel("Line 1 description").fill("Work");
      await page.getByLabel("Line 1 unit price").fill("100");
      await page.getByRole("button", { name: "Create invoice" }).click();
      await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);

      await page.getByRole("button", { name: "Duplicate" }).click();
      await expect(page).toHaveURL(/\/edit$/);
      await expect(page.getByLabel("Issue date")).toHaveValue(today());
    });
  });
}
