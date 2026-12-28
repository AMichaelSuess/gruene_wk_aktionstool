"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { buttonClassName } from "@/components/ui/Button";
import type { LoginLinkInfo } from "@/lib/api";
import { LOGIN_LINK_MINUTES } from "@/lib/login-link-config";
import LinkLoginForm from "../LinkLoginForm";
import LoginCard, { LinkError, LinkLoading } from "../LoginCard";
import NewAccountForm from "../NewAccountForm";
import PasswordForm from "../PasswordForm";
import { useLinkLookup } from "../useLinkLookup";

/**
 * Page behind the link in the login email. Opening it changes nothing, because
 * mail scanners open links too: experts and admins enter their password,
 * volunteers press a button, and everyone else can create an account.
 */
export default function ConfirmLoginPage() {
  const t = useTranslations("login");
  const { token, lookup, lookAgain } = useLinkLookup<LoginLinkInfo>("/api/login-links/lookup");

  if (!lookup) return <LinkLoading />;

  if (lookup.state === "ready") {
    const { email, needs, needsConsent, details } = lookup.data;
    switch (needs) {
      case "password":
        return (
          <LoginCard title={t("enterPassword")}>
            <PasswordForm
              key={token}
              email={email}
              token={token}
              needsConsent={needsConsent}
              // After 5 wrong passwords the link no longer works
              stillUsable={async () => (await lookAgain()).state !== "invalid"}
            />
          </LoginCard>
        );
      case "link":
        return (
          <LoginCard title={t("title")}>
            <LinkLoginForm key={token} email={email} token={token} needsConsent={needsConsent} onRejected={lookAgain} />
          </LoginCard>
        );
      case "newAccount":
        return (
          <LoginCard title={t("createAccount")} wide>
            <NewAccountForm key={token} email={email} token={token} details={details} onRejected={lookAgain} />
          </LoginCard>
        );
    }
  }

  if (lookup.state === "error") return <LinkError onRetry={lookAgain} />;

  return (
    <LoginCard title={t("linkExpired")}>
      <div className="space-y-4 text-ink">
        <p>
          {t("confirm.validity", { minutes: LOGIN_LINK_MINUTES })}
        </p>
        <p>
          {t("confirm.locked")}
        </p>
      </div>
      <Link href="/login" className={`${buttonClassName()} mt-6 w-full text-center`}>
        {t("confirm.requestNew")}
      </Link>
    </LoginCard>
  );
}
