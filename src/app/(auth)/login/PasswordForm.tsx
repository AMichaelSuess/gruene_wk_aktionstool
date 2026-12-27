"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { LoginError } from "./LoginCard";

const START_PAGE = "/manage/actions";

interface PasswordFormProps {
  email: string;
  /** From the login link; without it, the browser must be trusted for the address */
  token?: string;
  /** Called after a rejected login; false if the form can't be used any more */
  stillUsable?: () => Promise<boolean>;
}

/** Second step of the login: the password for an address that is already confirmed */
export default function PasswordForm({ email, token, stillUsable }: PasswordFormProps) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [trustBrowser, setTrustBrowser] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await signIn("credentials", {
        ...(token ? { token, trustBrowser: String(trustBrowser) } : { email }),
        password,
        redirect: false,
        // Otherwise Auth.js sends the current URL and keeps it in a cookie,
        // including the token in its fragment
        redirectTo: START_PAGE,
      });

      if (!result?.error) {
        router.push(START_PAGE);
        router.refresh();
        return;
      }
      if (stillUsable && !(await stillUsable())) return;
      setPassword("");
      setError(
        "Die Anmeldung hat nicht geklappt. Bitte prüfe dein Passwort. Nach 5 falschen Versuchen ist die Anmeldung für 15 Minuten gesperrt."
      );
    } catch {
      setError("Ein Fehler ist aufgetreten. Bitte versuche es erneut.");
    }
    setLoading(false);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Text, not a field: the address is fixed at this point */}
      <p className="text-ink">
        Du meldest dich an als <strong className="block wrap-anywhere">{email}</strong>
      </p>
      {/* Only for password managers, so they know which password to fill in */}
      <input
        type="email"
        name="username"
        value={email}
        readOnly
        autoComplete="username"
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      />
      <Input
        label="Passwort"
        type="password"
        name="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        autoFocus
        autoComplete="current-password"
      />

      {token && (
        <div>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={trustBrowser}
              onChange={(e) => setTrustBrowser(e.target.checked)}
              className="mt-0.5 w-5 h-5 shrink-0 accent-primary cursor-pointer"
            />
            <span className="text-sm text-ink">Auf diesem Gerät 30 Tage lang nur nach dem Passwort fragen</span>
          </label>
          <p className="mt-1 ml-8 text-sm text-gray-600">
            Bitte nur auf deinem eigenen Gerät ankreuzen, nicht an einem gemeinsam genutzten Computer.
          </p>
        </div>
      )}

      {error && <LoginError>{error}</LoginError>}

      <Button type="submit" loading={loading} className="w-full">
        Anmelden
      </Button>

      <p className="text-sm text-gray-600">
        Passwort vergessen? Ein Admin kann dir ein neues geben.
      </p>
    </form>
  );
}
