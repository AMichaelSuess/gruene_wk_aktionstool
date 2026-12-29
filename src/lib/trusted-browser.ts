import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

/**
 * Trusted browser: a signed cookie that replaces the login link for 30 days.
 * The password is still required on every login.
 *
 * It names the account and its session version, so a changed password or email
 * address invalidates it. Whether they still match is checked in
 * src/lib/credentials.ts against the database.
 */
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export interface TrustedBrowser {
  userId: string;
  sessionVersion: number;
}

// Like Auth.js: Secure whenever the app runs on https. "__Host-" keeps other
// subdomains from setting the cookie.
const secure = () => (process.env.NEXTAUTH_URL ?? "").startsWith("https://");
export const trustedBrowserCookie = () => `${secure() ? "__Host-" : ""}trusted-browser`;

function signature(payload: string): Buffer {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("NEXTAUTH_SECRET is missing");
  // The prefix keeps the signature from being valid for anything else signed with the secret
  return createHmac("sha256", secret).update(`trusted-browser:${payload}`).digest();
}

export function signTrustedBrowser({ userId, sessionVersion }: TrustedBrowser, now = Date.now()): string {
  const payload = `${userId}.${sessionVersion}.${now + MAX_AGE_SECONDS * 1000}`;
  return `${payload}.${signature(payload).toString("base64url")}`;
}

/** Null if the cookie is missing, forged or expired. */
export function verifyTrustedBrowser(value: string | undefined, now = Date.now()): TrustedBrowser | null {
  const match = /^(([\w-]+)\.(\d+)\.(\d+))\.([\w-]+)$/.exec(value ?? "");
  if (!match) return null;
  const [, payload, userId, sessionVersion, expiresAt, sent] = match;
  const expected = signature(payload);
  const actual = Buffer.from(sent, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  if (Number(expiresAt) <= now) return null;
  return { userId, sessionVersion: Number(sessionVersion) };
}

export async function readTrustedBrowser(): Promise<TrustedBrowser | null> {
  return verifyTrustedBrowser((await cookies()).get(trustedBrowserCookie())?.value);
}

/** Works in every route handler, also while Auth.js handles the login. */
export async function trustThisBrowser(user: TrustedBrowser): Promise<void> {
  (await cookies()).set(trustedBrowserCookie(), signTrustedBrowser(user), {
    httpOnly: true,
    secure: secure(),
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}
