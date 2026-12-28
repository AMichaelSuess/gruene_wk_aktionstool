"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import { readJson, type ErrorBody, type LoginStep } from "@/lib/api";
import { LOGIN_LINK_MINUTES } from "@/lib/login-link-config";
import LoginCard, { LinkLoading } from "./LoginCard";
import PasswordForm from "./PasswordForm";

// After a password change you land here logged out (all sessions end), and
// after deleting your account
function Notice() {
  const searchParams = useSearchParams();
  if (searchParams.has("accountDeleted")) {
    return (
      <p role="status" className="mb-4 text-sm font-bold text-success">
        Dein Konto wurde gelöscht. Bei Aktionen kannst du weiter mitmachen, auch ohne Konto.
      </p>
    );
  }
  if (!searchParams.has("passwordChanged")) return null;
  return (
    <p className="mb-4 text-sm font-bold text-success">
      Dein Passwort wurde geändert. Bitte melde dich jetzt mit dem neuen Passwort an. Dafür schicken wir dir
      noch einmal eine E-Mail.
    </p>
  );
}

function LoginSteps() {
  const { apiErrorText } = useErrorText();
  const [step, setStep] = useState<"email" | LoginStep["step"]>("email");
  const [needsConsent, setNeedsConsent] = useState(false);
  const [email, setEmail] = useState(useSearchParams().get("email") ?? "");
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
        const next = await readJson<LoginStep>(res);
        setNeedsConsent(next.step === "password" && next.needsConsent);
        setStep(next.step);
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
            Wir haben dir eine E-Mail geschickt. Bitte öffne den Link darin.
          </p>
          <p className="font-bold break-words">{email.trim()}</p>
          <p>Der Link gilt {LOGIN_LINK_MINUTES} Minuten. Diese Seite kannst du schließen.</p>
        </div>
        <div className="mt-6 border-t-ui border-line pt-4 text-sm text-gray-600">
          <p className="font-bold">Keine E-Mail bekommen?</p>
          <ul className="mt-1 list-disc pl-5 space-y-1">
            <li>Warte ein paar Minuten und schau auch im Spam-Ordner nach.</li>
            <li>Prüfe, ob die Adresse oben richtig geschrieben ist.</li>
            <li>Bist du Expert*in oder Admin? Dann nutze die Adresse, die bei uns hinterlegt ist.</li>
          </ul>
        </div>
        {otherAddress}
      </LoginCard>
    );
  }

  if (step === "password") {
    return (
      <LoginCard title="Passwort eingeben">
        <p className="mb-4 text-ink">Auf diesem Gerät brauchst du gerade keine E-Mail, nur dein Passwort.</p>
        <PasswordForm email={email.trim()} needsConsent={needsConsent} />
        {otherAddress}
      </LoginCard>
    );
  }

  return (
    <LoginCard title="Anmelden">
      <Notice />
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-ink">
          Gib deine E-Mail-Adresse ein. Wir schicken dir einen Link, mit dem es weitergeht, auch wenn du noch kein
          Konto hast.
        </p>
        <Input
          label="E-Mail"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="username"
        />
        {error && <FormError>{error}</FormError>}
        <Button type="submit" loading={loading} className="w-full">
          Weiter
        </Button>
      </form>
    </LoginCard>
  );
}

// `?email=…` fills in the address, e.g. for the link in the confirmation email
export default function LoginPage() {
  return (
    <Suspense fallback={<LinkLoading />}>
      <LoginSteps />
    </Suspense>
  );
}
