import type { Prisma, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { Locale } from "@/i18n/locales";
import { activityFields } from "./account-cleanup";
import { currentChapterId } from "./chapter-db";
import { prisma } from "./db";
import { clientIp, createFailureCounter, createRateLimiter } from "./rate-limit";
import { audit, emailPseudonym } from "./audit";
import { consentFields, isCurrentConsent, type ConsentVersion } from "./consent";
import { toLocale } from "./language";
import { findLoginToken, redeemLoginToken, takeLoginAttempt } from "./login-link";
import { fullName } from "./person-name";
import { loginMethod } from "./roles";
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
  platformAdmin: boolean;
  locale: Locale | null;
}

/** The teams in this chapter */
const withTeams = async () =>
  ({ teams: { where: { chapterId: await currentChapterId() }, select: { teamId: true } } }) satisfies Prisma.UserInclude;
type Account = Prisma.UserGetPayload<{ include: Awaited<ReturnType<typeof withTeams>> }>;

/** The account a login link was sent to */
async function accountOfToken(token: string): Promise<Account | null> {
  const found = await findLoginToken(token);
  if (!found) return null;
  return prisma.user.findUnique({ where: { email: found.email }, include: await withTeams() });
}

/**
 * The account this browser is trusted for, if it has this address. Looks up
 * the account of the cookie, never the address: without a valid cookie nobody
 * learns from the answer or its timing whether an address has an account.
 */
async function accountOfTrustedBrowser(email: string): Promise<Account | null> {
  const trusted = await readTrustedBrowser();
  if (!trusted) return null;
  const user = await prisma.user.findUnique({ where: { id: trusted.userId }, include: await withTeams() });
  return user && user.email === email && user.sessionVersion === trusted.sessionVersion ? user : null;
}

/**
 * How this account logs in; null if it can't, because it is inactive or has a
 * role this version doesn't know.
 */
const methodOf = (user: Account | null) => (user?.active ? loginMethod(user) : null);

/**
 * Whether this browser may skip the login link for the address. Only for
 * accounts with a password: for others, the cookie alone would be the login.
 */
export async function trustedAccount(email: string): Promise<{ needsConsent: boolean } | null> {
  const user = await accountOfTrustedBrowser(email);
  return user && methodOf(user) === "password" ? { needsConsent: !user.consentAt } : null;
}

class LoginRejected extends Error {}

/**
 * Last step of every login: uses up the token and records login and consent,
 * all or nothing. False if the account or the token changed in the meantime,
 * e.g. an admin just gave a volunteer another role.
 */
async function completeLogin(user: Account, token: string, newConsent: ConsentVersion | null): Promise<boolean> {
  try {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: user.id, role: user.role, active: true, sessionVersion: user.sessionVersion },
        data: { ...activityFields(), ...(newConsent ? consentFields(newConsent) : {}) },
      });
      if (count !== 1 || (token && !(await redeemLoginToken(token, tx)))) throw new LoginRejected();
    });
    return true;
  } catch (error) {
    if (error instanceof LoginRejected) return false;
    throw error;
  }
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

/**
 * Credentials check used by the NextAuth Credentials provider.
 *
 * Experts and admins: the password is only checked together with a second
 * proof, a valid token from the login email or the cookie of a trusted
 * browser. Volunteers have no password, the token alone logs them in. Which of
 * the two applies is decided by the role in the database at this moment, never
 * by the token or the page. Nobody logs in without having given their consent.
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
  if (!token && (!email || !password)) return null;

  const ip = request ? clientIp(request) : "unknown";
  const method = token ? "link" : "trustedBrowser";
  if (ipFailures.isBlocked(ip)) {
    if (!lockedAttemptLogged(ip)) audit("LOGIN_FAILED", null, { ip, method, reason: "locked" });
    return null;
  }

  const user = token ? await accountOfToken(token) : await accountOfTrustedBrowser(email);
  const needs = methodOf(user);
  if (!user || !needs || (needs === "link" && !token)) {
    // The password was not checked, so this only counts against the source,
    // not against the account: nobody can lock it with made-up requests
    ipFailures.recordFailure(ip);
    audit("LOGIN_FAILED", null, { ip, method, reason: "noProof", ...(email ? { emailHash: emailPseudonym(email) } : {}) });
    if (ipFailures.isBlocked(ip)) audit("LOGIN_LOCKED", null, { ip, locked: ["ip"] });
    return null;
  }

  // Also for the link: the page never asks someone who has already agreed
  const newConsent = !user.consentAt && isCurrentConsent(credentials?.consent) ? credentials.consent : null;
  const hasConsent = !!user.consentAt || !!newConsent;
  const reject = (reason: "noPassword" | "noConsent") => {
    audit("LOGIN_FAILED", null, { ip, emailHash: emailPseudonym(user.email), method, reason });
    return null;
  };

  if (needs === "link") {
    if (!hasConsent) return reject("noConsent");
    if (!(await completeLogin(user, token, newConsent))) return null;
    return succeed(user, { ip, method, trustBrowser: false }, newConsent);
  }

  // An account that needs a password, but only the link was sent
  if (!password) return reject("noPassword");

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

  // Without a password in the database (e.g. just promoted) none is right
  if (!user.password || !(await bcrypt.compare(password, user.password))) {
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

  if (!hasConsent) return reject("noConsent");
  if (!(await completeLogin(user, token, newConsent))) return null;

  pairFailures.reset(pair);
  emailFailures.reset(account);

  // Only after a login by link: a trusted browser doesn't extend its own trust
  const trustBrowser = !!token && credentials?.trustBrowser === "true";
  if (trustBrowser) await trustThisBrowser({ userId: user.id, sessionVersion: user.sessionVersion });
  return succeed(user, { ip, method, trustBrowser }, newConsent);
}

function succeed(
  user: Account,
  details: { ip: string; method: string; trustBrowser: boolean },
  newConsent: ConsentVersion | null
): AuthorizedUser {
  audit("LOGIN_SUCCEEDED", user.id, details);
  if (newConsent) audit("CONSENT_GIVEN", user.id, { version: newConsent });

  return {
    id: user.id,
    email: user.email,
    name: fullName(user),
    role: user.role,
    teamIds: user.teams.map((t) => t.teamId),
    sessionVersion: user.sessionVersion,
    mustChangePassword: user.mustChangePassword,
    platformAdmin: user.platformAdmin,
    locale: toLocale(user.locale),
  };
}
