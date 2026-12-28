"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { buttonClassName } from "@/components/ui/Button";
import type { AccountLinkInfo } from "@/lib/api";
import { ACCOUNT_LINK_HOURS } from "@/lib/login-link-config";
import LoginCard, { LinkError, LinkLoading } from "../LoginCard";
import NewAccountForm from "../NewAccountForm";
import { useLinkEmail, useLinkLookup } from "../useLinkLookup";

/**
 * Page behind "Konto anlegen" in the confirmation of a signup. Opening it
 * changes nothing, because mail scanners open links too.
 */
export default function CreateAccountPage() {
  const t = useTranslations("login");
  const { token, lookup, lookAgain } = useLinkLookup<AccountLinkInfo>("/api/accounts/lookup");
  const address = useLinkEmail();

  if (!lookup) return <LinkLoading title={t("createAccount")} wide />;
  if (lookup.state === "error") return <LinkError onRetry={lookAgain} />;

  if (lookup.state === "ready") {
    const { email, details } = lookup.data;
    return (
      <LoginCard title={t("createAccount")} wide>
        <NewAccountForm key={token} email={email} token={token} details={details} fromSignup onRejected={lookAgain} />
      </LoginCard>
    );
  }

  return (
    <LoginCard title={t("linkExpired")}>
      <div className="space-y-4 text-ink">
        <p>{t("createLink.maybeDone")}</p>
        <p>
          {t("createLink.expired", { hours: ACCOUNT_LINK_HOURS })}
        </p>
      </div>
      <Link
        href={address ? `/login?${new URLSearchParams({ email: address }).toString()}` : "/login"}
        className={`${buttonClassName()} mt-6 w-full text-center`}
      >
        {t("continue")}
      </Link>
    </LoginCard>
  );
}
