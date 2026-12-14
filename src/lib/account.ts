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

export type ChangePasswordResult =
  "changed" | "wrong_password" | "throttled" | "no_password";

// Needs the current password, so someone at an unlocked computer can't take
// over the account. Wrong guesses count toward the same limit as logins.
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<ChangePasswordResult> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, passwordHash: true },
  });
  // Accounts created with Google have no password to change.
  if (!user?.passwordHash) return "no_password";

  if (await isLoginThrottled(user.email)) return "throttled";
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    await recordLoginFailure(user.email);
    return "wrong_password";
  }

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
