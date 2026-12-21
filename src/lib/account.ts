import { db } from "@/lib/db";
import { isLoginThrottled, recordLoginFailure } from "@/lib/login-throttle";
import { hashPassword, verifyPassword } from "@/lib/password";

export async function getAccount(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true, passwordHash: true },
  });
  if (!user) return null;
  // Never hand the hash itself to a page.
  const { passwordHash, ...account } = user;
  return { ...account, hasPassword: passwordHash !== null };
}

export async function updateName(userId: string, name: string): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { name } });
}

type PasswordCheck = "ok" | "wrong_password" | "throttled" | "no_password";

// Asks for the password again before a sensitive change, so someone at an
// unlocked computer can't make it. Wrong guesses count toward the same limit
// as logins.
async function checkPassword(
  userId: string,
  password: string,
): Promise<PasswordCheck> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, passwordHash: true },
  });
  // Accounts created with Google have no password.
  if (!user?.passwordHash) return "no_password";

  if (await isLoginThrottled(user.email)) return "throttled";
  if (!(await verifyPassword(password, user.passwordHash))) {
    await recordLoginFailure(user.email);
    return "wrong_password";
  }
  return "ok";
}

export type ChangePasswordResult = "changed" | Exclude<PasswordCheck, "ok">;

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<ChangePasswordResult> {
  const check = await checkPassword(userId, currentPassword);
  if (check !== "ok") return check;

  await db.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(newPassword),
      // Logs out every device; the caller logs this one back in.
      sessionVersion: { increment: 1 },
    },
  });
  return "changed";
}
