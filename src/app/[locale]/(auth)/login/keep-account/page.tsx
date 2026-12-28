"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import Button, { buttonClassName } from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import { INACTIVE_MONTHS } from "@/lib/account-cleanup-config";
import LoginCard from "../LoginCard";
import { useLinkToken } from "../useLinkLookup";

/**
 * Page behind "Konto behalten" in the notice about an inactive account.
 * Opening it asks the server nothing and changes nothing, because mail scanners
 * open links too. Nobody is logged in here, so it shows no personal data.
 */
export default function KeepAccountPage() {
  const t = useTranslations("login");
  const token = useLinkToken();
  const [state, setState] = useState<"ask" | "saving" | "kept" | "invalid">("ask");
  const [error, setError] = useState("");

  async function handleKeep() {
    setError("");
    setState("saving");
    const res = await fetch("/api/accounts/keep", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    }).catch(() => null);
    if (res?.ok) {
      setState("kept");
    } else if (res?.status === 404) {
      setState("invalid");
    } else {
      setState("ask");
      setError(t("keep.failed"));
    }
  }

  if (state === "kept") {
    return (
      <LoginCard title={t("keep.kept")}>
        <p role="status" className="text-ink">
          {t("keep.thanks", { months: INACTIVE_MONTHS })}
        </p>
      </LoginCard>
    );
  }

  // null while rendering on the server
  if (state === "invalid" || token === "") {
    return (
      <LoginCard title={t("linkExpired")}>
        <div className="space-y-4 text-ink">
          <p>
            {t("keep.maybeDone")}
          </p>
          <p>{t("keep.notSure")}</p>
        </div>
        <Link href="/login" className={`${buttonClassName()} mt-6 w-full text-center`}>
          {t("toLogin")}
        </Link>
      </LoginCard>
    );
  }

  return (
    <LoginCard title={t("keep.question")}>
      <p className="text-ink">
        {t("keep.text", { months: INACTIVE_MONTHS })}
      </p>
      {error && <div className="mt-4"><FormError>{error}</FormError></div>}
      <Button className="mt-6 w-full" loading={state === "saving"} onClick={handleKeep}>
        {t("keep.submit")}
      </Button>
    </LoginCard>
  );
}
