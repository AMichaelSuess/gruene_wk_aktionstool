"use client";

import Link from "next/link";
import { buttonClassName } from "@/components/ui/Button";
import type { LoginLinkInfo } from "@/lib/api";
import { LOGIN_LINK_MINUTES } from "@/lib/login-link-config";
import LoginCard, { LinkError, LinkLoading } from "../LoginCard";
import PasswordForm from "../PasswordForm";
import { useLinkLookup } from "../useLinkLookup";

/**
 * Page behind the link in the login email. Opening it changes nothing, because
 * mail scanners open links too; only the password logs in.
 */
export default function ConfirmLoginPage() {
  const { token, lookup, lookAgain } = useLinkLookup<LoginLinkInfo>("/api/login-links/lookup");

  if (!lookup) return <LinkLoading />;

  if (lookup.state === "ready") {
    return (
      <LoginCard title="Passwort eingeben">
        <PasswordForm
          key={token}
          email={lookup.data.email}
          token={token}
          // After 5 wrong passwords the link no longer works
          stillUsable={async () => (await lookAgain()).state !== "invalid"}
        />
      </LoginCard>
    );
  }

  if (lookup.state === "error") return <LinkError onRetry={lookAgain} />;

  return (
    <LoginCard title="Dieser Link funktioniert nicht mehr">
      <div className="space-y-4 text-ink">
        <p>
          Ein Link gilt {LOGIN_LINK_MINUTES} Minuten und nur für eine Anmeldung. Du kannst dir einfach einen
          neuen schicken lassen.
        </p>
        <p>
          Hast du dein Passwort fünfmal falsch eingegeben? Dann warte bitte 15 Minuten, bevor du es mit einem
          neuen Link versuchst.
        </p>
      </div>
      <Link href="/login" className={`${buttonClassName()} mt-6 w-full text-center`}>
        Neuen Link anfordern
      </Link>
    </LoginCard>
  );
}
