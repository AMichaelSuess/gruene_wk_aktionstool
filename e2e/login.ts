/**
 * Login in E2E tests. The mail sink refuses mail to most addresses and the database
 * holds only the hash of a token, so tests write their own login link into the E2E
 * database. Only chapters.spec.ts and platform.spec.ts read links from emails.
 */
import { createHash, randomBytes } from "crypto";
import type { APIRequestContext, Page } from "@playwright/test";
import { FIRST_CHAPTER_ID } from "../src/lib/chapter-import";
import { db, expect } from "./test";

/** Created by settings.spec.ts, which stores the session */
export const PLATFORM_ADMIN = { email: "platform-admin@e2e.test", password: "platform-admin-1" };
export const PLATFORM_ADMIN_STATE = "e2e/.auth/platform-admin.json";

/** Path of a login link for the address, like the one in the email */
export async function loginLink(email: string, expiresAt = new Date(Date.now() + 15 * 60 * 1000), chapterId = FIRST_CHAPTER_ID): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await db.loginToken.create({
    data: { chapterId, tokenHash: createHash("sha256").update(token).digest("hex"), email, expiresAt },
  });
  return `/login/confirm#token=${token}`;
}

/** Path of the link "Konto anlegen", like the one in the confirmation of a signup */
export async function accountLink(email: string, expiresAt = new Date(Date.now() + 60 * 60 * 1000), chapterId = FIRST_CHAPTER_ID): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await db.accountToken.create({
    data: { chapterId, tokenHash: createHash("sha256").update(token).digest("hex"), email, expiresAt },
  });
  return `/login/create-account#token=${token}&email=${encodeURIComponent(email)}`;
}

/** Path of a link to choose a password, like the one in an invitation or reset */
export async function passwordLink(email: string): Promise<string> {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const token = randomBytes(32).toString("hex");
  await db.passwordToken.create({
    data: {
      chapterId: FIRST_CHAPTER_ID,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      userId: user.id,
      sessionVersion: user.sessionVersion,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  return `/login/set-password#token=${token}`;
}

export const tokenOf = (link: string) => link.split("#token=")[1].split("&")[0];

/** Calls the NextAuth callback like an attacker would, without the pages. Returns whether there is a session. */
export async function callCallback(request: APIRequestContext, fields: Record<string, string>): Promise<boolean> {
  const { csrfToken } = (await (await request.get("/api/auth/csrf")).json()) as { csrfToken: string };
  await request.post("/api/auth/callback/credentials", {
    form: { ...fields, csrfToken },
    headers: { "X-Auth-Return-Redirect": "1" },
  });
  const session = (await (await request.get("/api/auth/session")).json()) as { user?: unknown } | null;
  return !!session?.user;
}

export async function submitPassword(page: Page, password: string) {
  await page.getByLabel("Passwort", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Anmelden" }).click();
}

/** Opens a new link and enters the password */
export async function login(page: Page, account: { email: string; password: string }) {
  await page.goto(await loginLink(account.email));
  await expect(page.getByText(account.email)).toBeVisible();
  await submitPassword(page, account.password);
}

/** Opens a new link and presses the button; volunteers need no password */
export async function loginAsVolunteer(page: Page, email: string) {
  await page.goto(await loginLink(email));
  await page.getByRole("button", { name: "Jetzt anmelden" }).click();
}
