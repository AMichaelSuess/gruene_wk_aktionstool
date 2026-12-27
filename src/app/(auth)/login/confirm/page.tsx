"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Button, { buttonClassName } from "@/components/ui/Button";
import { readJson, type LoginLinkInfo } from "@/lib/api";
import { LOGIN_LINK_MINUTES } from "@/lib/login-link-config";
import LoginCard from "../LoginCard";
import PasswordForm from "../PasswordForm";

// The token is in the fragment, which only the browser sees, not the server.
// Opening a second link in the same tab changes just the fragment.
function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const tokenInUrl = () => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";

type Lookup = { state: "ready"; email: string } | { state: "invalid" } | { state: "error" };

async function lookUp(token: string): Promise<Lookup> {
  if (!token) return { state: "invalid" };
  try {
    const res = await fetch("/api/login-links/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (res.ok) return { state: "ready", email: (await readJson<LoginLinkInfo>(res)).email };
    return { state: res.status === 404 || res.status === 400 ? "invalid" : "error" };
  } catch {
    return { state: "error" };
  }
}

/**
 * Page behind the link in the login email. Opening it changes nothing, because
 * mail scanners open links too; only the password logs in.
 */
export default function ConfirmLoginPage() {
  // null while rendering on the server
  const token = useSyncExternalStore<string | null>(subscribe, tokenInUrl, () => null);
  const [result, setResult] = useState<{ token: string; lookup: Lookup } | null>(null);

  useEffect(() => {
    if (token === null) return;
    let current = true;
    void lookUp(token).then((lookup) => {
      if (current) setResult({ token, lookup });
    });
    return () => {
      current = false;
    };
  }, [token]);

  const lookup = result && result.token === token ? result.lookup : null;

  if (token === null || !lookup) {
    return (
      <LoginCard title="Anmelden">
        <p className="text-ink">Lade…</p>
      </LoginCard>
    );
  }

  if (lookup.state === "ready") {
    return (
      <LoginCard title="Passwort eingeben">
        <PasswordForm
          key={token}
          email={lookup.email}
          token={token}
          stillUsable={async () => {
            // After 5 wrong passwords the link no longer works
            const again = await lookUp(token);
            if (again.state === "invalid") setResult({ token, lookup: again });
            return again.state !== "invalid";
          }}
        />
      </LoginCard>
    );
  }

  if (lookup.state === "error") {
    return (
      <LoginCard title="Das hat nicht geklappt">
        <p className="text-ink">Bitte warte einen Moment und versuche es dann noch einmal.</p>
        <Button className="mt-6 w-full" onClick={async () => setResult({ token, lookup: await lookUp(token) })}>
          Noch einmal versuchen
        </Button>
      </LoginCard>
    );
  }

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
