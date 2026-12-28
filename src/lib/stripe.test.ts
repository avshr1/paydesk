import { afterEach, describe, expect, it, vi } from "vitest";

async function loadStripe(key?: string, webhookSecret?: string) {
  vi.resetModules();
  vi.stubEnv("STRIPE_SECRET_KEY", key);
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", webhookSecret);
  return (await import("@/lib/stripe")).stripe;
}

describe("stripe", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("needs the webhook secret too, or payments would go unnoticed", async () => {
    expect(await loadStripe()).toBeNull();
    expect(await loadStripe("sk_test_x")).toBeNull();
    expect(await loadStripe("sk_test_x", "whsec_x")).not.toBeNull();
  });
});
