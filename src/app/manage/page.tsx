import { redirect } from "next/navigation";

// The internal area starts with the action list
export default function ManagePage() {
  redirect("/manage/actions");
}
