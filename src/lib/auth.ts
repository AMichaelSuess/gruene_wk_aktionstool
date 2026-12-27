import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import type { Role } from "@prisma/client";
import { prisma } from "./db";
import { logAuthError } from "./auth-logger";
import { authorizeCredentials } from "./credentials";

// Maximum duration of a session from login. Auth.js extends the cookie on
// every use; without this limit a session would run forever.
export const MAX_SESSION_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "E-Mail", type: "email" },
        password: { label: "Passwort", type: "password" },
      },
      authorize: (credentials, request) => authorizeCredentials(credentials, request),
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60, // 24 hours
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
        token.loginAt = Date.now();
        token.lastChecked = Date.now();
      }

      // Fixed upper limit, regardless of how often the session is used
      if (Date.now() - ((token.loginAt as number | undefined) ?? 0) > MAX_SESSION_AGE_MS) {
        return null;
      }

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
            name: true,
            sessionVersion: true,
            teams: { select: { teamId: true } },
          },
        });
        // Session invalidated: deactivated or deleted user, or the
        // password was changed since login
        if (!dbUser || !dbUser.active || dbUser.sessionVersion !== token.sessionVersion) {
          return null;
        }
        token.role = dbUser.role;
        token.name = dbUser.name;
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
      }
      return session;
    },
  },
});
