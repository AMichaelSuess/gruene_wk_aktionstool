"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { readJson, type ErrorBody, type LoginStep } from "@/lib/api";
import { apiErrorText } from "@/lib/error-text";
import { LOGIN_LINK_MINUTES } from "@/lib/login-link-config";
import LoginCard, { LoginError } from "./LoginCard";
import PasswordForm from "./PasswordForm";

// After a password change you land here logged out (all sessions end)
function PasswordChangedNotice() {
  const searchParams = useSearchParams();
  if (!searchParams.has("passwordChanged")) return null;
  return (
    <p className="mb-4 text-sm font-bold text-success">
      Dein Passwort wurde geändert. Bitte melde dich jetzt mit dem neuen Passwort an. Dafür schicken wir dir
      noch einmal eine E-Mail.
    </p>
  );
}

export default function LoginPage() {
  const [step, setStep] = useState<"email" | LoginStep["step"]>("email");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/login-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        setStep((await readJson<LoginStep>(res)).step);
      } else {
        const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
        setError(apiErrorText(data, "Ein Fehler ist aufgetreten. Bitte versuche es erneut."));
      }
    } catch {
      setError("Ein Fehler ist aufgetreten. Bitte versuche es erneut.");
    }
    setLoading(false);
  }

  const otherAddress = (
    <Button variant="secondary" className="mt-6 w-full" onClick={() => setStep("email")}>
      Andere Adresse eingeben
    </Button>
  );

  if (step === "checkEmail") {
    return (
      <LoginCard title="Schau in dein Postfach">
        <div role="status" className="space-y-4 text-ink">
          <p>
            Wenn es zu dieser Adresse ein Konto gibt, haben wir dir eine E-Mail geschickt. Bitte öffne den Link
            darin.
          </p>
          <p className="font-bold break-words">{email.trim()}</p>
          <p>Der Link gilt {LOGIN_LINK_MINUTES} Minuten. Diese Seite kannst du schließen.</p>
        </div>
        <div className="mt-6 border-t-ui border-line pt-4 text-sm text-gray-600">
          <p className="font-bold">Keine E-Mail bekommen?</p>
          <ul className="mt-1 list-disc pl-5 space-y-1">
            <li>Warte ein paar Minuten und schau auch im Spam-Ordner nach.</li>
            <li>Prüfe, ob die Adresse oben richtig geschrieben ist.</li>
            <li>Nutze die Adresse, die bei uns für dein Konto hinterlegt ist.</li>
          </ul>
        </div>
        {otherAddress}
      </LoginCard>
    );
  }

  if (step === "password") {
    return (
      <LoginCard title="Passwort eingeben">
        <PasswordForm email={email.trim()} />
        {otherAddress}
      </LoginCard>
    );
  }

  return (
    <LoginCard title="Anmelden">
      <Suspense fallback={null}>
        <PasswordChangedNotice />
      </Suspense>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="E-Mail"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="username"
        />
        <p className="text-sm text-gray-600">
          Wir schicken dir eine E-Mail mit einem Link. Danach gibst du dein Passwort ein.
        </p>
        {error && <LoginError>{error}</LoginError>}
        <Button type="submit" loading={loading} className="w-full">
          Weiter
        </Button>
      </form>
    </LoginCard>
  );
}
