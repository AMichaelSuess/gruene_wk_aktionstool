import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import type { Role } from "@prisma/client";
import { currentChapterId } from "./chapter-db";
import { prisma } from "./db";
import { isUuid } from "./ids";
import { logAuthError } from "./auth-logger";
import { authorizeCredentials } from "./credentials";
import { toLocale } from "./language";
import { fullName } from "./person-name";
import { isLocale } from "@/i18n/locales";

// Duration of a session from login, without an inactivity limit. Auth.js
// extends the cookie on every use, so `maxAge` alone would let a session run
// forever: the jwt callback ends it this long after the login.
export const MAX_SESSION_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        // Token from the login email, or the address in a trusted browser
        token: { type: "text" },
        email: { type: "email" },
        password: { type: "password" },
        trustBrowser: { type: "text" },
        // Version of the consent text the person agreed to on the page
        consent: { type: "text" },
      },
      authorize: (credentials, request) => authorizeCredentials(credentials, request),
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: MAX_SESSION_AGE_MS / 1000,
  },
  logger: { error: logAuthError },
  pages: {
    signIn: "/login",
  },
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.role = user.role;
        token.teamIds = user.teamIds;
        token.sessionVersion = user.sessionVersion;
        token.mustChangePassword = user.mustChangePassword;
        token.platformAdmin = user.platformAdmin;
        token.locale = user.locale;
        token.loginAt = Date.now();
        token.lastChecked = Date.now();
      }

      // Fixed upper limit, regardless of how often the session is used
      if (Date.now() - ((token.loginAt as number | undefined) ?? 0) > MAX_SESSION_AGE_MS) {
        return null;
      }

      // From before the change to UUIDs (December 2026): the account has another ID now
      if (!isUuid(token.sub ?? "")) return null;

      // Check user status, role and teams in the DB every 5 minutes (SEC-04),
      // so that demotions, team removals and password changes also reach
      // running sessions
      // trigger "update": the person changed their account (e.g. the name), reload right away
      const CHECK_INTERVAL = 5 * 60 * 1000; // 5 minutes
      if (trigger === "update" || Date.now() - ((token.lastChecked as number | undefined) ?? 0) > CHECK_INTERVAL) {
        const dbUser = await prisma.user.findUnique({
          where: { id: token.sub! },
          select: {
            active: true,
            role: true,
            firstName: true,
            lastName: true,
            sessionVersion: true,
            mustChangePassword: true,
            platformAdmin: true,
            locale: true,
            teams: { where: { chapterId: await currentChapterId() }, select: { teamId: true } },
          },
        });
        // Session invalidated: deactivated or deleted user, or password or
        // email address were changed since login
        if (!dbUser || !dbUser.active || dbUser.sessionVersion !== token.sessionVersion) {
          return null;
        }
        token.role = dbUser.role;
        token.name = fullName(dbUser);
        token.mustChangePassword = dbUser.mustChangePassword;
        token.platformAdmin = dbUser.platformAdmin;
        token.locale = toLocale(dbUser.locale);
        token.teamIds = dbUser.teams.map((t) => t.teamId);
        token.lastChecked = Date.now();
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub!;
        session.user.role = token.role as Role;
        session.user.teamIds = (token.teamIds as string[]) ?? [];
        session.user.mustChangePassword = token.mustChangePassword === true;
        session.user.platformAdmin = token.platformAdmin === true;
        session.user.locale = isLocale(token.locale) ? token.locale : null;
      }
      return session;
    },
  },
});
