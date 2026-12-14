import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import type { Provider } from "next-auth/providers";
import { TooManyAttempts } from "@/lib/auth-errors";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { isLoginThrottled, recordLoginFailure } from "@/lib/login-throttle";
import { verifyPassword } from "@/lib/password";
import { logInSchema } from "@/lib/validation/auth";

// Compared against when the email doesn't exist, so a login attempt takes the
// same time either way and doesn't reveal which emails have accounts.
const DUMMY_HASH =
  "$2b$12$GTqSUsWfnIQNf4NZXbnclO0Tz/0DQDeoT59nYhUhfbTz4Loa518RS";

const providers: Provider[] = [
  Credentials({
    credentials: { email: {}, password: {} },
    async authorize(credentials) {
      const parsed = logInSchema.safeParse(credentials);
      if (!parsed.success) return null;
      const { email, password } = parsed.data;

      // Checked before the password, so a locked-out email can't keep guessing.
      if (await isLoginThrottled(email)) throw new TooManyAttempts();

      const user = await db.user.findUnique({ where: { email } });
      const valid = await verifyPassword(
        password,
        user?.passwordHash ?? DUMMY_HASH,
      );
      if (!user?.passwordHash || !valid) {
        await recordLoginFailure(email);
        return null;
      }

      return {
        id: user.id,
        email: user.email,
        name: user.name,
        sessionVersion: user.sessionVersion,
      };
    },
  }),
];

// Google login is only enabled once its credentials are configured.
if (env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET) {
  providers.push(Google);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // JWT sessions: see docs/decisions.md #6.
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers,
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true;

      // Only accept Google accounts whose email Google has verified.
      if (profile?.email_verified !== true || !profile.email) return false;

      // Sign-up doesn't verify emails yet, so a password account with this
      // email may have been created by someone else. Don't let Google log
      // into it, or that person would keep access through the password.
      const existing = await db.user.findUnique({
        where: { email: profile.email.toLowerCase() },
        select: { passwordHash: true },
      });
      if (existing?.passwordHash) return "/login?error=OAuthAccountNotLinked";

      return true;
    },
    async jwt({ token, user, account }) {
      if (account?.provider === "google" && token.email) {
        // Find or create the Paydesk user for this Google account.
        const dbUser = await db.user.upsert({
          where: { email: token.email.toLowerCase() },
          update: {},
          create: { email: token.email.toLowerCase(), name: token.name },
        });
        token.userId = dbUser.id;
        token.sessionVersion = dbUser.sessionVersion;
      } else if (user?.id) {
        token.userId = user.id;
        token.sessionVersion = user.sessionVersion;
      }
      return token;
    },
    session({ session, token }) {
      if (token.userId) session.user.id = token.userId;
      // Logins from before this field existed count as version 0.
      session.user.sessionVersion = token.sessionVersion ?? 0;
      return session;
    },
  },
});
