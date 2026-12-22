"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Link from "next/link";
import { readJson, type ErrorBody, type SignupResult } from "@/lib/api";

// Shown on every success screen. The signup response deliberately does not say
// whether someone was already registered (otherwise anyone could look that up).
export const BEREITS_ANGEMELDET_HINWEIS =
  "Falls du schon angemeldet warst, bleibt deine Anmeldung einfach bestehen.";

/** Result for one action, as POST /api/signups returns it */
export interface AnmeldeErgebnis {
  aktionId: string;
  success?: boolean;
  error?: string;
}

/** Why a signup for an action failed, in words for the volunteer */
export function fehlerText(error: string | undefined): string {
  if (error === "Aktion ist bereits voll") return "Alle Plätze sind schon vergeben.";
  if (error === "Aktion nicht verfügbar") return "Die Aktion wurde abgesagt oder hat schon begonnen.";
  return "Es ist ein Fehler aufgetreten. Bitte versuche es später noch einmal.";
}

interface AnmeldeFormularProps {
  selectedIds: string[];
  /** Called once the request went through, with one result per action */
  onSuccess: (ergebnisse: AnmeldeErgebnis[]) => void;
}

export default function AnmeldeFormular({
  selectedIds,
  onSuccess,
}: AnmeldeFormularProps) {
  const [form, setForm] = useState({
    vorname: "",
    nachname: "",
    email: "",
    telefon: "",
    signalName: "",
    datenschutz: false,
    honeypot: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [vornameError, setVornameError] = useState("");
  const [nachnameError, setNachnameError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [contactError, setContactError] = useState("");
  const [signalError, setSignalError] = useState("");
  const [datenschutzError, setDatenschutzError] = useState("");

  const TELEFON_REGEX = /^[\d\s+\-()\/]{6,20}$/;

  function updateForm(field: string, value: string | boolean) {
    setForm({ ...form, [field]: value });
    if (field === "vorname") setVornameError("");
    if (field === "nachname") setNachnameError("");
    if (field === "email") setEmailError("");
    if (field === "datenschutz") setDatenschutzError("");
    if (field === "telefon" || field === "signalName") {
      setContactError("");
    }
    if (field === "signalName") {
      setSignalError("");
    }
  }


  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setVornameError("");
    setNachnameError("");
    setEmailError("");
    setContactError("");
    setSignalError("");
    setDatenschutzError("");

    let hasError = false;

    if (!form.vorname || form.vorname.trim().length < 2) {
      setVornameError("Vorname muss mindestens 2 Zeichen lang sein");
      hasError = true;
    }
    if (!form.nachname || form.nachname.trim().length < 2) {
      setNachnameError("Nachname muss mindestens 2 Zeichen lang sein");
      hasError = true;
    }
    if (!form.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setEmailError("Bitte gib eine gültige E-Mail-Adresse ein");
      hasError = true;
    }
    if (!form.telefon && !form.signalName) {
      setContactError("Bitte gib eine Telefonnummer oder einen Signal-Nutzernamen an");
      hasError = true;
    } else if (form.telefon && !TELEFON_REGEX.test(form.telefon)) {
      setContactError("Bitte gib eine gültige Telefonnummer ein");
      hasError = true;
    } else if (form.signalName && !/^[a-zA-Z0-9_]{2,32}\.\d+$/.test(form.signalName)) {
      setSignalError("Bitte gib deinen Signal-Nutzernamen ein (Format: name.123)");
      hasError = true;
    }
    if (!form.datenschutz) {
      setDatenschutzError("Du musst der Datenschutzerklärung zustimmen");
      hasError = true;
    }

    if (hasError) return;

    setLoading(true);

    try {
      const res = await fetch("/api/signups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aktionIds: selectedIds,
          vorname: form.vorname,
          nachname: form.nachname,
          email: form.email,
          telefon: form.telefon || null,
          signalName: form.signalName || null,
          datenschutz: form.datenschutz,
          honeypot: form.honeypot,
        }),
      });

      if (res.ok) {
        const data = await readJson<SignupResult>(res);
        // Without results (bot trap answer) every selected action counts as done
        const ergebnisse: AnmeldeErgebnis[] =
          "results" in data ? data.results : selectedIds.map((aktionId) => ({ aktionId, success: true }));
        onSuccess(ergebnisse);
      } else {
        const data = await readJson<ErrorBody>(res);
        setError(data.error || "Fehler bei der Anmeldung");
      }
    } catch {
      setError("Verbindungsfehler. Bitte versuche es erneut.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <form onSubmit={handleSubmit} className="space-y-4">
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
              value={form.vorname}
              onChange={(e) => updateForm("vorname", e.target.value)}
              error={vornameError}
            />
          </div>
          <div>
            <Input
              label="Nachname"
              hint="Pflichtfeld"
              value={form.nachname}
              onChange={(e) => updateForm("nachname", e.target.value)}
              error={nachnameError}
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
              value={form.telefon}
              onChange={(e) => updateForm("telefon", e.target.value)}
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
              id="datenschutz-page"
              checked={form.datenschutz}
              onChange={(e) => updateForm("datenschutz", e.target.checked)}
              className="sr-only"
            />
            <label
              htmlFor="datenschutz-page"
              className={`w-5 h-5 border-ui border-line-strong flex items-center justify-center cursor-pointer transition-colors ${
                form.datenschutz ? "bg-primary" : "bg-white"
              }`}
            >
              {form.datenschutz && (
                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="square" strokeLinejoin="miter" d="M5 13l4 4L19 7" />
                </svg>
              )}
            </label>
          </div>
          <div>
            <label htmlFor="datenschutz-page" className="text-sm text-gray-700 cursor-pointer">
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
            {datenschutzError && <p className="mt-1 text-sm font-bold text-danger">{datenschutzError}</p>}
          </div>
        </div>

        {error && (
          <div className="bg-white rounded-control border-ui border-danger text-ink p-3 text-sm font-bold">
            {error}
          </div>
        )}

        <Button type="submit" loading={loading} size="lg" className="w-full sm:w-auto">
          Jetzt anmelden
        </Button>
      </form>
    </div>
  );
}
