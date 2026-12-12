import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";

test("every kind of response carries the security headers", async ({
  request,
}) => {
  for (const path of ["/", "/login", "/api/health", "/i/unknown"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["content-security-policy"], path).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["x-powered-by"], path).toBeUndefined();
  }

  // Invoice links hold a secret token, so they keep the stricter policy.
  const invoice = (await request.get("/i/unknown")).headers();
  expect(invoice["referrer-policy"]).toBe("no-referrer");
});

test("another site can't show the app in a frame", async ({
  page,
  baseURL,
}) => {
  const server = createServer((_request, response) => {
    response.setHeader("content-type", "text/html");
    response.end(`<h1>Evil</h1><iframe src="${baseURL}/login"></iframe>`);
  }).listen(0);

  try {
    const { port } = server.address() as AddressInfo;
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForLoadState("networkidle");

    await expect(page.getByRole("heading", { name: "Evil" })).toBeVisible();
    await expect(
      page.frameLocator("iframe").getByRole("button", { name: "Log in" }),
    ).toHaveCount(0);
  } finally {
    server.close();
  }
});
