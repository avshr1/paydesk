import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
  isLoginThrottled: vi.fn(),
  recordLoginFailure: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: { user: { findUnique: mocks.findUnique, update: mocks.update } },
}));
vi.mock("@/lib/login-throttle", () => ({
  isLoginThrottled: mocks.isLoginThrottled,
  recordLoginFailure: mocks.recordLoginFailure,
}));

const { changePassword, getAccount } = await import("@/lib/account");
const { hashPassword, verifyPassword } = await import("@/lib/password");
const { changePasswordSchema } = await import("@/lib/validation/account");

const passwordHash = await hashPassword("old-password");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findUnique.mockResolvedValue({
    name: "Ada",
    email: "ada@example.com",
    passwordHash,
  });
  mocks.isLoginThrottled.mockResolvedValue(false);
});

describe("getAccount", () => {
  it("says whether there's a password without exposing the hash", async () => {
    expect(await getAccount("user_1")).toEqual({
      name: "Ada",
      email: "ada@example.com",
      hasPassword: true,
    });
  });
});

describe("changePassword", () => {
  it("stores a hash of the new password", async () => {
    expect(await changePassword("user_1", "old-password", "new-password")).toBe(
      "changed",
    );
    const { where, data } = mocks.update.mock.calls[0]![0];
    expect(where).toEqual({ id: "user_1" });
    expect(await verifyPassword("new-password", data.passwordHash)).toBe(true);
    // Every login made with the old password stops working.
    expect(data.sessionVersion).toEqual({ increment: 1 });
  });

  it("refuses a wrong current password and counts the failure", async () => {
    expect(await changePassword("user_1", "guess", "new-password")).toBe(
      "wrong_password",
    );
    expect(mocks.recordLoginFailure).toHaveBeenCalledWith("ada@example.com");
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("refuses even the right password while locked out", async () => {
    mocks.isLoginThrottled.mockResolvedValue(true);

    expect(await changePassword("user_1", "old-password", "new-password")).toBe(
      "throttled",
    );
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("does nothing for a Google account without a password", async () => {
    mocks.findUnique.mockResolvedValue({
      email: "ada@example.com",
      passwordHash: null,
    });

    expect(await changePassword("user_1", "", "new-password")).toBe(
      "no_password",
    );
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe("changePasswordSchema", () => {
  it("requires the new passwords to match", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "old-password",
      newPassword: "new-password",
      confirmPassword: "new-passwrod",
    });

    expect(result.error?.issues[0]).toMatchObject({
      path: ["confirmPassword"],
      message: "Passwords don't match",
    });
  });
});
