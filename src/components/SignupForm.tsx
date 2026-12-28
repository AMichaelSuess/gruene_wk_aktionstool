"use client";

import { useState } from "react";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FieldError from "@/components/ui/FieldError";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import {
  contactErrors,
  NameFields,
  PhoneSignalFields,
  withoutErrorOf,
  type ContactErrors,
} from "@/components/ContactFields";
import { Link } from "@/i18n/navigation";
import { readJson, type ErrorBody, type Me, type SignupResult } from "@/lib/api";
import type { ApiErrorCode } from "@/lib/api-errors";

// Shown on every success screen. The signup response deliberately does not say
// whether someone was already registered (otherwise anyone could look that up).
export const ALREADY_SIGNED_UP_NOTICE =
  "Falls du schon angemeldet warst, bleibt deine Anmeldung einfach bestehen.";

/**
 * On every success screen without a login. Like the notice above, the text is
 * the same whether or not the address has an account; only the email differs.
 */
export function AccountOffer() {
  return (
    <div className="mt-6 rounded-card border-ui border-line bg-muted p-4 text-ink">
      <p className="font-bold">Möchtest du deine Anmeldungen später ansehen oder ändern?</p>
      <p className="mt-1">
        Das geht mit einem Konto. Es ist freiwillig, und du brauchst kein Passwort. Tippe dafür einfach auf den Knopf in
        der Bestätigungs-E-Mail.
      </p>
    </div>
  );
}

/** Result for one action, as POST /api/signups returns it */
export interface SignupOutcome {
  actionId: string;
  success?: boolean;
  code?: ApiErrorCode;
}

/** Why a signup for an action failed, in words for the volunteer */
export function errorText(code: ApiErrorCode | undefined): string {
  if (code === "actionFull") return "Alle Plätze sind schon vergeben.";
  if (code === "actionUnavailable") return "Die Aktion wurde abgesagt oder hat schon begonnen.";
  return "Es ist ein Fehler aufgetreten. Bitte versuche es später noch einmal.";
}

interface SignupFormProps {
  selectedIds: string[];
  /**
   * Called once the request went through, with one result per action and
   * whether saving the details in the account failed
   */
  onSuccess: (results: SignupOutcome[], notRemembered: boolean) => void;
  /** Logged in: fills in the form and offers to save the details */
  account?: Me;
}

export default function SignupForm({
  selectedIds,
  onSuccess,
  account,
}: SignupFormProps) {
  const { apiErrorText } = useErrorText();
  const [form, setForm] = useState({
    firstName: account?.firstName ?? "",
    lastName: account?.lastName ?? "",
    email: account?.email ?? "",
    phone: account?.phone ?? "",
    signalName: account?.signalName ?? "",
    // Never filled in: the consent counts for this signup
    privacy: false,
    honeypot: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [remember, setRemember] = useState(false);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [emailError, setEmailError] = useState("");
  const [privacyError, setPrivacyError] = useState("");

  function updateForm(field: keyof typeof form, value: string | boolean) {
    setForm({ ...form, [field]: value });
    setErrors(withoutErrorOf(errors, field));
    if (field === "email") setEmailError("");
    if (field === "privacy") setPrivacyError("");
  }


  /** The signup is saved at this point, so a failure here must not look like one there */
  async function saveInAccount(): Promise<boolean> {
    const { firstName, lastName, phone, signalName } = form;
    const res = await fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName, lastName, phone, signalName }),
    }).catch(() => null);
    return res?.ok === true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setEmailError("");
    setPrivacyError("");

    const found = contactErrors(form);
    setErrors(found);
    let hasError = Object.keys(found).length > 0;

    if (!form.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setEmailError("Bitte gib eine gültige E-Mail-Adresse ein");
      hasError = true;
    }
    if (!form.privacy) {
      setPrivacyError("Du musst der Datenschutzerklärung zustimmen");
      hasError = true;
    }

    if (hasError) return;

    setLoading(true);

    try {
      const res = await fetch("/api/signups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actionIds: selectedIds,
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email,
          phone: form.phone || null,
          signalName: form.signalName || null,
          privacy: form.privacy,
          honeypot: form.honeypot,
        }),
      });

      if (res.ok) {
        const data = await readJson<SignupResult>(res);
        // Without results (bot trap answer) every selected action counts as done
        const results: SignupOutcome[] =
          "results" in data ? data.results : selectedIds.map((actionId) => ({ actionId, success: true }));
        const saved = !remember || (await saveInAccount());
        onSuccess(results, !saved);
      } else {
        const data = await readJson<ErrorBody>(res);
        setError(apiErrorText(data, "Fehler bei der Anmeldung"));
      }
    } catch {
      setError("Verbindungsfehler. Bitte versuche es erneut.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl">
      {/* handleSubmit checks every field itself, so all errors show at once */}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Honeypot - hidden from humans */}
        <div className="hidden" aria-hidden="true">
          <input
            type="text"
            name="website"
            value={form.honeypot}
            onChange={(e) => updateForm("honeypot", e.target.value)}
            tabIndex={-1}
            autoComplete="off"
          />
        </div>

        <NameFields values={form} errors={errors} onChange={updateForm} />

        <div>
          <Input
            label="E-Mail"
            hint="Pflichtfeld"
            type="email"
            value={form.email}
            onChange={(e) => updateForm("email", e.target.value)}
            error={emailError}
          />
        </div>

        <PhoneSignalFields values={form} errors={errors} onChange={updateForm} />

        {account && (
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="mt-0.5 w-5 h-5 shrink-0 accent-primary cursor-pointer"
            />
            <span className="text-sm text-gray-700">
              Angaben für die nächste Anmeldung merken
              <span className="block text-xs text-gray-500">
                Wir speichern Name, Telefonnummer und Signal-Nutzernamen in deinem Konto.
              </span>
            </span>
          </label>
        )}

        <div className="flex items-start gap-3">
          {/* Square brutalist checkbox */}
          <div className="relative mt-1 shrink-0">
            <input
              type="checkbox"
              id="privacy-consent"
              checked={form.privacy}
              onChange={(e) => updateForm("privacy", e.target.checked)}
              className="sr-only"
            />
            <label
              htmlFor="privacy-consent"
              className={`w-5 h-5 border-ui border-line-strong flex items-center justify-center cursor-pointer transition-colors ${
                form.privacy ? "bg-primary" : "bg-white"
              }`}
            >
              {form.privacy && (
                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="square" strokeLinejoin="miter" d="M5 13l4 4L19 7" />
                </svg>
              )}
            </label>
          </div>
          <div>
            <label htmlFor="privacy-consent" className="text-sm text-gray-700 cursor-pointer">
              Ich stimme der Verarbeitung meiner Daten zum Zweck der Koordination
              von Wahlkampfaktionen zu.{" "}
              <Link
                href="/privacy"
                target="_blank"
                className="text-primary font-bold hover:underline"
              >
                Datenschutzerklärung
              </Link>
            </label>
            <p className="text-xs text-gray-400 mt-0.5">Pflichtfeld</p>
            {privacyError && <FieldError>{privacyError}</FieldError>}
          </div>
        </div>

        {error && <FormError>{error}</FormError>}

        <Button type="submit" loading={loading} size="lg" className="w-full sm:w-auto">
          Jetzt anmelden
        </Button>
      </form>
    </div>
  );
}
