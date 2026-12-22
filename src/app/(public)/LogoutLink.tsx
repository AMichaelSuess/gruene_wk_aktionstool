"use client";

import { signOut } from "next-auth/react";

// Logout in the footer of the public pages, in place of the login link
export default function LogoutLink() {
  return (
    <button
      onClick={() => signOut({ callbackUrl: "/" })}
      className="hover:text-white transition-colors case-ui tracking-ui font-bold"
    >
      Logout
    </button>
  );
}
