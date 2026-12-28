import { signIn } from "next-auth/react";

/** Leads everyone to the first page of their role, see pageRedirect() in src/lib/roles.ts */
export const VOLUNTEER_START_PAGE = "/manage";

/** Logs in with the link alone. False if the server refuses, e.g. because the account needs a password. */
export async function logInWithLink(token: string, consent?: string): Promise<boolean> {
  const result = await signIn("credentials", {
    token,
    ...(consent ? { consent } : {}),
    redirect: false,
    // Otherwise Auth.js keeps the current URL in a cookie, including the token
    redirectTo: VOLUNTEER_START_PAGE,
  });
  return !result?.error;
}
