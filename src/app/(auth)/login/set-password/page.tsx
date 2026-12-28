"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useErrorText } from "@/components/useErrorText";
import Button, { buttonClassName } from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import { readJson, type ErrorBody, type PasswordLinkInfo, type PasswordLinkRedeemed } from "@/lib/api";
import { CONSENT_VERSION } from "@/lib/consent";
import ConsentCheckbox from "../ConsentCheckbox";
import FixedAddress from "../FixedAddress";
import LoginCard, { LinkError, LinkLoading } from "../LoginCard";
import { useLinkLookup } from "../useLinkLookup";

const START_PAGE = "/manage/actions";

interface NewPasswordFormProps {
  email: string;
  token: string;
  /** Has not agreed to having an account yet */
  needsConsent: boolean;
  /** Called when the server refuses the link */
  onInvalid: () => Promise<unknown>;
}

function NewPasswordForm({ email, token, needsConsent, onInvalid }: NewPasswordFormProps) {
  const { apiErrorText } = useErrorText();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== repeated) {
      setError("Die beiden Passwörter stimmen nicht überein.");
      return;
    }
    setSaving(true);

    let loginToken: string;
    try {
      const res = await fetch("/api/password-links/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password, ...(consent ? { consent: CONSENT_VERSION } : {}) }),
      });
      if (!res.ok) {
        const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
        setError(apiErrorText(data, "Das Passwort konnte nicht gespeichert werden."));
        setSaving(false);
        if (res.status === 404) await onInvalid();
        return;
      }
      loginToken = (await readJson<PasswordLinkRedeemed>(res)).loginToken;
    } catch {
      setError("Ein Fehler ist aufgetreten. Bitte versuche es erneut.");
      setSaving(false);
      return;
    }

    // The password is saved. If only the login fails, the normal one works.
    // redirectTo: see PasswordForm
    const result = await signIn("credentials", {
      token: loginToken,
      password,
      redirect: false,
      redirectTo: START_PAGE,
    }).catch(() => undefined);
    router.push(result && !result.error ? START_PAGE : "/login?passwordChanged=1");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FixedAddress label="Für dein Konto" email={email} />
      <Input
        label="Neues Passwort"
        hint="mindestens 12 Zeichen"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        minLength={12}
        autoFocus
      />
      <Input
        label="Neues Passwort wiederholen"
        type="password"
        autoComplete="new-password"
        value={repeated}
        onChange={(e) => setRepeated(e.target.value)}
        required
      />
      <p className="text-sm text-gray-600">
        Nimm ein Passwort, das du nirgends sonst benutzt, vor allem nicht für dein E-Mail-Postfach.
      </p>
      {needsConsent && <ConsentCheckbox checked={consent} onChange={setConsent} />}
      {error && <FormError>{error}</FormError>}
      <Button type="submit" loading={saving} className="w-full">
        Speichern und anmelden
      </Button>
    </form>
  );
}

/** Page behind the link in an invitation or a password reset. Opening it changes nothing. */
export default function SetPasswordPage() {
  const { token, lookup, lookAgain } = useLinkLookup<PasswordLinkInfo>("/api/password-links/lookup");

  if (!lookup) return <LinkLoading />;

  if (lookup.state === "ready") {
    return (
      <LoginCard title="Passwort wählen">
        <NewPasswordForm
          key={token}
          email={lookup.data.email}
          token={token}
          needsConsent={lookup.data.needsConsent}
          onInvalid={lookAgain}
        />
      </LoginCard>
    );
  }

  if (lookup.state === "error") return <LinkError onRetry={lookAgain} />;

  return (
    <LoginCard title="Dieser Link funktioniert nicht mehr">
      <div className="space-y-4 text-ink">
        <p>
          <strong>Du hast dein Passwort schon gewählt?</strong> Dann melde dich ganz normal an.
        </p>
        <p>
          <strong>Du hast mehrere E-Mails bekommen?</strong> Nur der Link in der neuesten funktioniert.
        </p>
        <p>Sonst ist der Link abgelaufen. Bitte einen Admin, dir einen neuen zu schicken.</p>
      </div>
      <Link href="/login" className={`${buttonClassName()} mt-6 w-full text-center`}>
        Zur Anmeldung
      </Link>
    </LoginCard>
  );
}
