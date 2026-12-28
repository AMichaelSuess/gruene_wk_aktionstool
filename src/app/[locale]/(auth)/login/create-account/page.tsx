"use client";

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
  const { token, lookup, lookAgain } = useLinkLookup<AccountLinkInfo>("/api/accounts/lookup");
  const address = useLinkEmail();

  if (!lookup) return <LinkLoading title="Konto anlegen" wide />;
  if (lookup.state === "error") return <LinkError onRetry={lookAgain} />;

  if (lookup.state === "ready") {
    const { email, details } = lookup.data;
    return (
      <LoginCard title="Konto anlegen" wide>
        <NewAccountForm key={token} email={email} token={token} details={details} fromSignup onRejected={lookAgain} />
      </LoginCard>
    );
  }

  return (
    <LoginCard title="Dieser Link funktioniert nicht mehr">
      <div className="space-y-4 text-ink">
        <p>Vielleicht hast du dein Konto schon angelegt. Dann melde dich einfach an.</p>
        <p>
          Du hast noch kein Konto? Der Link gilt nur {ACCOUNT_LINK_HOURS} Stunden. Wir schicken dir gern einen neuen.
          Deine Anmeldung für die Aktion gilt weiterhin.
        </p>
      </div>
      <Link
        href={address ? `/login?${new URLSearchParams({ email: address }).toString()}` : "/login"}
        className={`${buttonClassName()} mt-6 w-full text-center`}
      >
        Weiter
      </Link>
    </LoginCard>
  );
}
