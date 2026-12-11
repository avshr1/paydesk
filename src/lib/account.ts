import { db } from "@/lib/db";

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
