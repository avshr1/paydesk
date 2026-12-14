import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), findUnique: vi.fn() }));

vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db", () => ({ db: { user: { findUnique: mocks.findUnique } } }));

const { getLoggedInUser } = await import("@/lib/session");

const user = { id: "user_1", email: "ada@example.com", sessionVersion: 2 };

describe("getLoggedInUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ user: { id: "user_1", sessionVersion: 2 } });
    mocks.findUnique.mockResolvedValue(user);
  });

  it("accepts a login with the current version", async () => {
    expect(await getLoggedInUser()).toEqual({
      id: "user_1",
      email: "ada@example.com",
    });
  });

  it("rejects a login from before the version was raised", async () => {
    mocks.findUnique.mockResolvedValue({ ...user, sessionVersion: 3 });

    expect(await getLoggedInUser()).toBeNull();
  });

  it("rejects a login for an account that no longer exists", async () => {
    mocks.findUnique.mockResolvedValue(null);

    expect(await getLoggedInUser()).toBeNull();
  });

  it("doesn't query the database without a login cookie", async () => {
    mocks.auth.mockResolvedValue(null);

    expect(await getLoggedInUser()).toBeNull();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
