/**
 * Login in E2E tests. The mail sink drops every mail and the database holds
 * only the hash of a token, so tests write their own login link into the E2E
 * database instead of reading one from an email.
 */
import { createHash, randomBytes } from "crypto";
import type { Page } from "@playwright/test";
import { db, expect } from "./test";

/** Path of a login link for the address, like the one in the email */
export async function loginLink(email: string, expiresAt = new Date(Date.now() + 15 * 60 * 1000)): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await db.loginToken.create({
    data: { tokenHash: createHash("sha256").update(token).digest("hex"), email, expiresAt },
  });
  return `/login/confirm#token=${token}`;
}

/** Path of a link to choose a password, like the one in an invitation or reset */
export async function passwordLink(email: string): Promise<string> {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const token = randomBytes(32).toString("hex");
  await db.passwordToken.create({
    data: {
      tokenHash: createHash("sha256").update(token).digest("hex"),
      userId: user.id,
      sessionVersion: user.sessionVersion,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  return `/login/set-password#token=${token}`;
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
