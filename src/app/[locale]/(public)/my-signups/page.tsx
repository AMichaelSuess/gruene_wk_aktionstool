import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { auth } from "@/lib/auth";

/**
 * Link "Meine Anmeldungen ansehen" in the confirmation emails, with the address
 * the signup was made with: straight to the page for someone who is logged in,
 * otherwise to the login with the address filled in.
 */
export default async function MySignupsLinkPage({ searchParams }: { searchParams: Promise<{ email?: string | string[] }> }) {
  const locale = await getLocale();
  if (await auth()) redirect({ href: "/manage/my-signups", locale });
  const { email } = await searchParams;
  redirect({ href: typeof email === "string" ? `/login?${new URLSearchParams({ email }).toString()}` : "/login", locale });
}
