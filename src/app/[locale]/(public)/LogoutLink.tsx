"use client";

import { useLogOut } from "@/components/useLogOut";

// Logout in the footer of the public pages, in place of the login link
export default function LogoutLink() {
  const logOut = useLogOut();
  return (
    <button
      onClick={() => logOut("/")}
      className="hover:text-white transition-colors case-ui tracking-ui font-bold"
    >
      Logout
    </button>
  );
}
