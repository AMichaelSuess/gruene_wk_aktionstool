"use client";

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
      setError("Das hat leider nicht geklappt. Bitte versuche es in ein paar Minuten noch einmal.");
    }
  }

  if (state === "kept") {
    return (
      <LoginCard title="Dein Konto bleibt bestehen">
        <p role="status" className="text-ink">
          Danke! Wir behalten dein Konto weitere {INACTIVE_MONTHS} Monate. Du kannst diese Seite schließen.
        </p>
      </LoginCard>
    );
  }

  // null while rendering on the server
  if (state === "invalid" || token === "") {
    return (
      <LoginCard title="Dieser Link funktioniert nicht mehr">
        <div className="space-y-4 text-ink">
          <p>
            Vielleicht hast du schon bestätigt, dass du dein Konto behalten möchtest, oder dich seitdem angemeldet. Dann
            ist alles in Ordnung.
          </p>
          <p>Du bist nicht sicher? Melde dich einfach an. Auch damit bleibt dein Konto bestehen.</p>
        </div>
        <Link href="/login" className={`${buttonClassName()} mt-6 w-full text-center`}>
          Zur Anmeldung
        </Link>
      </LoginCard>
    );
  }

  return (
    <LoginCard title="Konto behalten?">
      <p className="text-ink">
        Möchtest du dein Konto behalten? Dann tippe auf den Knopf. Es bleibt dann weitere {INACTIVE_MONTHS} Monate
        bestehen.
      </p>
      {error && <div className="mt-4"><FormError>{error}</FormError></div>}
      <Button className="mt-6 w-full" loading={state === "saving"} onClick={handleKeep}>
        Konto behalten
      </Button>
    </LoginCard>
  );
}
