import { expect, test } from "@playwright/test";
import pg from "pg";

test("mark an invoice as sent and share the link yourself", async ({
  page,
  browser,
}) => {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Mark Sent");
  await page.getByLabel("Email").fill(`mark-${Date.now()}@paydesk.test`);
  await page.getByLabel("Password").fill("mark-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/clients/new");
  await page.getByLabel("Name").fill("Grace Hopper");
  await page.getByLabel("Email").fill("grace@example.com");
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page).toHaveURL(/\/clients$/);

  await page.goto("/invoices/new");
  await page.getByLabel("Line 1 description").fill("Consulting");
  await page.getByLabel("Line 1 unit price").fill("0");
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);
  const invoiceUrl = page.url();

  page.on("dialog", (dialog) => dialog.accept());
  const status = page.locator("main h1 + span");
  const markSent = page.getByRole("button", { name: "Mark as sent" });

  // $0 can't be paid, so it can't be sent.
  await markSent.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "at least $0.50",
  );
  await expect(status).toHaveText("Draft");

  await page.getByRole("link", { name: "Edit draft" }).click();
  await page.getByLabel("Line 1 unit price").fill("250");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(invoiceUrl);

  await markSent.click();
  await expect(status).toHaveText("Sent");
  await expect(markSent).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Edit draft" })).toHaveCount(0);

  // Nothing was emailed, and the link works for someone who isn't logged in.
  await expect(page.getByRole("region", { name: "Email history" })).toHaveCount(
    0,
  );
  const link = await page.locator("main code").textContent();
  const context = await browser.newContext();
  const client = await context.newPage();
  await client.goto(link!);
  await expect(client.getByRole("heading", { name: "INV-0001" })).toBeVisible();
  await expect(
    client.getByRole("button", { name: "Pay $250.00" }),
  ).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.getByRole("main")).toContainText("$250.00");

  // A mistake can be undone: the link stops working and edits are back.
  await page.goto(invoiceUrl);
  const backToDraft = page.getByRole("button", { name: "Back to draft" });
  await backToDraft.click();
  await expect(status).toHaveText("Draft");
  await expect(backToDraft).toHaveCount(0);
  expect((await client.goto(link!))?.status()).toBe(404);

  await page.getByRole("link", { name: "Edit draft" }).click();
  await page.getByLabel("Line 1 unit price").fill("300");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(invoiceUrl);

  // Sending it again brings the same link back, with the new total.
  await markSent.click();
  await expect(status).toHaveText("Sent");
  await client.goto(link!);
  await expect(
    client.getByRole("button", { name: "Pay $300.00" }),
  ).toBeVisible();
  await context.close();

  // Once the client has been emailed, it stays locked.
  if (process.env.DATABASE_URL) {
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    await db.query(
      `INSERT INTO "EmailLog" (id, "invoiceId", type, "to", status)
       VALUES ($1, $2, 'REMINDER', 'grace@example.com', 'SENT')`,
      [`log_${Date.now()}`, new URL(invoiceUrl).pathname.split("/").pop()],
    );
    await db.end();
    // Still on screen from before the email, but the server refuses.
    await backToDraft.click();
    await expect(backToDraft).toHaveCount(0);
    await expect(status).toHaveText("Sent");
    await expect(
      page.getByRole("region", { name: "Email history" }),
    ).toBeVisible();
  }
});
