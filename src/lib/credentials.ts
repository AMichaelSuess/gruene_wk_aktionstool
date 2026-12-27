import type { Prisma, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { clientIp, createFailureCounter, createRateLimiter } from "./rate-limit";
import { audit, emailPseudonym } from "./audit";
import { findLoginToken, redeemLoginToken, takeLoginAttempt } from "./login-link";
import { isStaff } from "./roles";
import { readTrustedBrowser, trustThisBrowser } from "./trusted-browser";

// Online guessing limits (in memory, reset on deploy/restart)
const FAILURE_WINDOW = 15 * 60 * 1000; // 15 minutes
// Per account and source: someone guessing from one place is stopped after 5
// tries, but cannot lock the owner out, who logs in from another address.
const pairFailures = createFailureCounter(5, FAILURE_WINDOW);
// Per account from anywhere: backstop against guessing spread over many IPs
const emailFailures = createFailureCounter(50, FAILURE_WINDOW);
const ipFailures = createFailureCounter(20, FAILURE_WINDOW);
// Attempts during a lockout are logged at most once a minute per source, so
// they leave a trace but can't flood the log
const lockedAttemptLogged = createRateLimiter(1, 60 * 1000);

export interface AuthorizedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  teamIds: string[];
  sessionVersion: number;
  mustChangePassword: boolean;
}

const WITH_TEAMS = { teams: { select: { teamId: true } } } satisfies Prisma.UserInclude;
type Account = Prisma.UserGetPayload<{ include: typeof WITH_TEAMS }>;

/** The account a login link was sent to */
async function accountOfToken(token: string): Promise<Account | null> {
  const found = await findLoginToken(token);
  if (!found) return null;
  return prisma.user.findUnique({ where: { email: found.email }, include: WITH_TEAMS });
}

/**
 * The account this browser is trusted for, if it has this address. Looks up
 * the account of the cookie, never the address: without a valid cookie nobody
 * learns from the answer or its timing whether an address has an account.
 */
async function accountOfTrustedBrowser(email: string): Promise<Account | null> {
  const trusted = await readTrustedBrowser();
  if (!trusted) return null;
  const user = await prisma.user.findUnique({ where: { id: trusted.userId }, include: WITH_TEAMS });
  return user && user.email === email && user.sessionVersion === trusted.sessionVersion ? user : null;
}

/** Only active staff log in with a password. A role this version doesn't know can't log in at all. */
function mayLogIn(user: Account | null): user is Account {
  return !!user && user.active && isStaff(user);
}

/** Whether this browser may skip the login link for the address */
export async function isTrustedFor(email: string): Promise<boolean> {
  return mayLogIn(await accountOfTrustedBrowser(email));
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

/**
 * Credentials check used by the NextAuth Credentials provider.
 *
 * The password is only checked together with a second proof: a valid token from
 * the login email, or the cookie of a trusted browser. Role and status come
 * from the database at this moment, never from the token or the page.
 *
 * Returns null for every kind of failure, so the login page cannot tell them
 * apart.
 */
export async function authorizeCredentials(
  credentials: Partial<Record<string, unknown>> | undefined,
  request?: Request
): Promise<AuthorizedUser | null> {
  const token = text(credentials?.token);
  const email = text(credentials?.email).trim().toLowerCase();
  const password = text(credentials?.password);
  if (!password || (!token && !email)) return null;

  const ip = request ? clientIp(request) : "unknown";
  const method = token ? "link" : "trustedBrowser";
  if (ipFailures.isBlocked(ip)) {
    if (!lockedAttemptLogged(ip)) audit("LOGIN_FAILED", null, { ip, method, reason: "locked" });
    return null;
  }

  const user = token ? await accountOfToken(token) : await accountOfTrustedBrowser(email);
  if (!mayLogIn(user)) {
    // The password was not checked, so this only counts against the source,
    // not against the account: nobody can lock it with made-up requests
    ipFailures.recordFailure(ip);
    audit("LOGIN_FAILED", null, { ip, method, reason: "noProof", ...(email ? { emailHash: emailPseudonym(email) } : {}) });
    if (ipFailures.isBlocked(ip)) audit("LOGIN_LOCKED", null, { ip, locked: ["ip"] });
    return null;
  }

  // The version goes up with every new password: failures count against the
  // password they were made for, so a reset also ends the lockout
  const account = `${user.email}|${user.sessionVersion}`;
  const pair = `${account}|${ip}`;
  const emailHash = emailPseudonym(user.email);
  if (pairFailures.isBlocked(pair) || emailFailures.isBlocked(account)) {
    if (!lockedAttemptLogged(pair)) audit("LOGIN_FAILED", null, { ip, emailHash, method, reason: "locked" });
    return null;
  }

  // Used up or expired in the meantime, e.g. by a parallel request
  if (token && !(await takeLoginAttempt(token))) return null;

  if (!(await bcrypt.compare(password, user.password))) {
    pairFailures.recordFailure(pair);
    emailFailures.recordFailure(account);
    ipFailures.recordFailure(ip);
    audit("LOGIN_FAILED", null, { ip, emailHash, method, reason: "password" });
    // Attempts are not counted while blocked, so this fires once per window
    const locked = [
      ...(pairFailures.isBlocked(pair) ? ["email+ip"] : []),
      ...(emailFailures.isBlocked(account) ? ["email"] : []),
      ...(ipFailures.isBlocked(ip) ? ["ip"] : []),
    ];
    if (locked.length > 0) {
      audit("LOGIN_LOCKED", null, { ip, emailHash, locked });
    }
    return null;
  }

  if (token && !(await redeemLoginToken(token))) return null;

  pairFailures.reset(pair);
  emailFailures.reset(account);

  // Only after a login by link: a trusted browser doesn't extend its own trust
  const trustBrowser = !!token && credentials?.trustBrowser === "true";
  if (trustBrowser) await trustThisBrowser({ userId: user.id, sessionVersion: user.sessionVersion });
  audit("LOGIN_SUCCEEDED", user.id, { ip, method, trustBrowser });

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    teamIds: user.teams.map((t) => t.teamId),
    sessionVersion: user.sessionVersion,
    mustChangePassword: user.mustChangePassword,
  };
}
