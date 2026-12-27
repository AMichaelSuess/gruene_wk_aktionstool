import { redirect } from "next/navigation";

// The internal area starts with the action list. Other roles never get here: the
// proxy sends them to their first page (pageRedirect() in src/lib/roles.ts)
export default function ManagePage() {
  redirect("/manage/actions");
}
