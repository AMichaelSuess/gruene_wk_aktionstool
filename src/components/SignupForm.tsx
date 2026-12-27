"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import FieldError from "@/components/ui/FieldError";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Link from "next/link";
import { readJson, type ErrorBody, type SignupResult } from "@/lib/api";
import type { ApiErrorCode } from "@/lib/api-errors";
import { apiErrorText } from "@/lib/error-text";

// Shown on every success screen. The signup response deliberately does not say
// whether someone was already registered (otherwise anyone could look that up).
export const ALREADY_SIGNED_UP_NOTICE =
  "Falls du schon angemeldet warst, bleibt deine Anmeldung einfach bestehen.";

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
  /** Called once the request went through, with one result per action */
  onSuccess: (results: SignupOutcome[]) => void;
}

export default function SignupForm({
  selectedIds,
  onSuccess,
}: SignupFormProps) {
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    signalName: "",
    privacy: false,
    honeypot: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [firstNameError, setFirstNameError] = useState("");
  const [lastNameError, setLastNameError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [contactError, setContactError] = useState("");
  const [signalError, setSignalError] = useState("");
  const [privacyError, setPrivacyError] = useState("");

  const PHONE_REGEX = /^[\d\s+\-()\/]{6,20}$/;

  function updateForm(field: keyof typeof form, value: string | boolean) {
    setForm({ ...form, [field]: value });
    if (field === "firstName") setFirstNameError("");
    if (field === "lastName") setLastNameError("");
    if (field === "email") setEmailError("");
    if (field === "privacy") setPrivacyError("");
    if (field === "phone" || field === "signalName") {
      setContactError("");
    }
    if (field === "signalName") {
      setSignalError("");
    }
  }


  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setFirstNameError("");
    setLastNameError("");
    setEmailError("");
    setContactError("");
    setSignalError("");
    setPrivacyError("");

    let hasError = false;

    if (!form.firstName || form.firstName.trim().length < 2) {
      setFirstNameError("Vorname muss mindestens 2 Zeichen lang sein");
      hasError = true;
    }
    if (!form.lastName || form.lastName.trim().length < 2) {
      setLastNameError("Nachname muss mindestens 2 Zeichen lang sein");
      hasError = true;
    }
    if (!form.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setEmailError("Bitte gib eine gültige E-Mail-Adresse ein");
      hasError = true;
    }
    if (!form.phone && !form.signalName) {
      setContactError("Bitte gib eine Telefonnummer oder einen Signal-Nutzernamen an");
      hasError = true;
    } else if (form.phone && !PHONE_REGEX.test(form.phone)) {
      setContactError("Bitte gib eine gültige Telefonnummer ein");
      hasError = true;
    } else if (form.signalName && !/^[a-zA-Z0-9_]{2,32}\.\d+$/.test(form.signalName)) {
      setSignalError("Bitte gib deinen Signal-Nutzernamen ein (Format: name.123)");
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
        onSuccess(results);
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Input
              label="Vorname"
              hint="Pflichtfeld"
              value={form.firstName}
              onChange={(e) => updateForm("firstName", e.target.value)}
              error={firstNameError}
            />
          </div>
          <div>
            <Input
              label="Nachname"
              hint="Pflichtfeld"
              value={form.lastName}
              onChange={(e) => updateForm("lastName", e.target.value)}
              error={lastNameError}
            />
          </div>
        </div>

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

        {!contactError && (
          <p className="text-sm font-bold text-info mt-1">
            Bitte gib mindestens eine Telefonnummer <span className="case-ui font-black">ODER</span> einen Signal-Nutzernamen an.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Input
              label="Telefonnummer"
              hint="Alternativ Signal-Nutzername"
              type="tel"
              value={form.phone}
              onChange={(e) => updateForm("phone", e.target.value)}
              error={contactError}
            />
          </div>
          <div>
            <Input
              label="Signal-Nutzername"
              hint="Alternativ Telefonnummer"
              value={form.signalName}
              onChange={(e) => updateForm("signalName", e.target.value)}
              placeholder="z.B. name.123"
              error={signalError}
            />
          </div>
        </div>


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
