import { expect, test } from "@playwright/test";

test("export invoices as a safe CSV", async ({ page, browser }) => {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Cass Export");
  await page.getByLabel("Email").fill(`csv-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("export-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // A client name that a spreadsheet would run as a formula.
  await page.goto("/clients/new");
  await page.getByLabel("Name").fill('=HYPERLINK("http://evil.example","x")');
  await page.getByLabel("Email").fill("evil@example.com");
  await page.getByLabel("Company (optional)").fill("Navy Labs, Inc.");
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page).toHaveURL(/\/clients$/);

  await page.goto("/invoices/new");
  await page.getByLabel("Tax rate (%)").fill("8.25");
  await page.getByLabel("Line 1 description").fill("Website design");
  await page.getByLabel("Line 1 quantity").fill("10");
  await page.getByLabel("Line 1 unit price").fill("75");
  await page.getByRole("button", { name: "+ Add line item" }).click();
  await page.getByLabel("Line 2 description").fill("Hosting (annual)");
  await page.getByLabel("Line 2 unit price").fill("120");
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);

  await page.goto("/invoices");
  const href = await page
    .getByRole("link", { name: "Export CSV" })
    .getAttribute("href");
  expect(href).toBe("/invoices/export");

  const res = await page.request.get(href!);
  expect(res.headers()["content-type"]).toContain("text/csv");
  expect(res.headers()["content-disposition"]).toMatch(
    /attachment; filename="paydesk-invoices-\d{4}-\d{2}-\d{2}\.csv"/,
  );
  const [header, row, ...rest] = (await res.text()).split("\r\n");
  expect(header).toBe(
    "Number,Client,Company,Client email,Status,Issue date,Due date,Paid date,Subtotal,Tax,Total,Currency",
  );
  expect(row).toMatch(
    /^INV-0001,"'=HYPERLINK\(""http:\/\/evil\.example"",""x""\)","Navy Labs, Inc\.",evil@example\.com,DRAFT,\d{4}-\d{2}-\d{2},\d{4}-\d{2}-\d{2},,870,71\.78,941\.78,USD$/,
  );
  expect(rest).toEqual([""]); // just the trailing line break

  // The status filter carries over: no paid invoices yet.
  await page.goto("/invoices?status=PAID");
  await expect(page.getByRole("link", { name: "Export CSV" })).toHaveCount(0);
  const paidOnly = await page.request.get("/invoices/export?status=PAID");
  expect((await paidOnly.text()).trim().split("\r\n")).toHaveLength(1);

  // Logged out, there's nothing to download.
  const stranger = await browser.newContext();
  const anon = await stranger.request.get(
    `${new URL(page.url()).origin}/invoices/export`,
    { maxRedirects: 0 },
  );
  expect(anon.status()).not.toBe(200);
  expect(await anon.text()).not.toContain("INV-0001");
  await stranger.close();
});
