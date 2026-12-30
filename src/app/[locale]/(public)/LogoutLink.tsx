"use client";

import { useTranslations } from "next-intl";
import { useLogOut } from "@/components/useLogOut";

// Logout in the footer of the public pages; the login link is in the header
export default function LogoutLink() {
  const t = useTranslations("public.footer");
  const logOut = useLogOut();
  return (
    <button
      onClick={() => logOut("/")}
      className="hover:text-white transition-colors case-ui tracking-ui font-bold"
    >
      {t("logout")}
    </button>
  );
}
