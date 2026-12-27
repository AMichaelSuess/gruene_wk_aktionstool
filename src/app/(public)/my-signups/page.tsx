import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

/**
 * Link "Meine Anmeldungen ansehen" in the confirmation emails, with the address
 * the signup was made with: straight to the page for someone who is logged in,
 * otherwise to the login with the address filled in.
 */
export default async function MySignupsLinkPage({ searchParams }: { searchParams: Promise<{ email?: string | string[] }> }) {
  if (await auth()) redirect("/manage/my-signups");
  const { email } = await searchParams;
  redirect(typeof email === "string" ? `/login?${new URLSearchParams({ email }).toString()}` : "/login");
}
