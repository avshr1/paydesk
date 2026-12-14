import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";

// The logged-in user, or null. The login cookie alone isn't enough: raising a
// user's sessionVersion (after a password change) revokes every login made
// before it, so compare with the database. Use this instead of auth(), which
// only reads the cookie. cache() shares one lookup per page load.
export const getLoggedInUser = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, sessionVersion: true },
  });
  if (!user || user.sessionVersion !== session.user.sessionVersion) return null;
  return { id: user.id, email: user.email };
});

// Returns the logged-in user's ID, or sends them to the login page.
// Use this in every page and Server Action that touches user data.
export async function requireUserId(): Promise<string> {
  const user = await getLoggedInUser();
  if (!user) redirect("/login");
  return user.id;
}
