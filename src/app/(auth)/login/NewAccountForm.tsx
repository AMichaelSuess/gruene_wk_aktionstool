"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import { readJson, type AccountLinkInfo, type ErrorBody, type NewAccount } from "@/lib/api";
import { CONSENT_VERSION } from "@/lib/consent";
import { apiErrorText } from "@/lib/error-text";
import ConsentCheckbox from "./ConsentCheckbox";
import { logInWithLink, VOLUNTEER_START_PAGE } from "./linkLogin";

interface NewAccountFormProps {
  email: string;
  token: string;
  /** From the latest signup with this address; without one, only the name is asked for */
  details: AccountLinkInfo["details"];
  /** The person comes from the confirmation of a signup, not from the login page */
  fromSignup?: boolean;
  /** Called when the server refuses the link: asks what it is good for now */
  onRejected: () => Promise<unknown>;
}

/** For an address without an account. Nothing is created before the button is pressed. */
export default function NewAccountForm({ email, token, details, fromSignup = false, onRejected }: NewAccountFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [person, setPerson] = useState(
    details && { ...details, phone: details.phone ?? "", signalName: details.signalName ?? "" }
  );
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const update = (field: "firstName" | "lastName" | "phone" | "signalName", value: string) =>
    setPerson((prev) => prev && { ...prev, [field]: value });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...(person ?? { name }), ...(consent ? { consent: CONSENT_VERSION } : {}) }),
      });
      if (!res.ok) {
        const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
        setError(apiErrorText(data, "Das Konto konnte nicht angelegt werden."));
        // Expired, or the address got an account in the meantime
        if (res.status === 404) await onRejected();
      } else if (await logInWithLink((await readJson<NewAccount>(res)).loginToken)) {
        router.push(VOLUNTEER_START_PAGE);
        router.refresh();
        return;
      } else {
        // The account exists: now the page offers the normal login
        await onRejected();
      }
    } catch {
      setError("Ein Fehler ist aufgetreten. Bitte versuche es erneut.");
    }
    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-ink">
        {/* From the login page, the address may have a typo */}
        {!fromSignup && "Für diese Adresse gibt es noch kein Konto. "}
        Mit einem Konto kannst du deine Anmeldungen für Aktionen ansehen, ändern und absagen. Du brauchst kein Passwort:
        Zum Anmelden schicken wir dir jedes Mal einen Link an <strong className="wrap-anywhere">{email}</strong>.
      </p>
      {!fromSignup && (
        <p className="rounded-card border-ui border-line bg-muted p-3 text-sm text-ink">
          <strong>Bist du Expert*in oder Admin?</strong> Dann lege hier bitte kein Konto an. Melde dich mit der Adresse
          an, die bei uns hinterlegt ist.
        </p>
      )}
      {person ? (
        <>
          <p className="text-ink">
            Stimmen diese Angaben noch? Wir nehmen sie auch für deine nächste Anmeldung.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Vorname"
              autoComplete="given-name"
              value={person.firstName}
              onChange={(e) => update("firstName", e.target.value)}
              required
              minLength={2}
              maxLength={100}
            />
            <Input
              label="Nachname"
              autoComplete="family-name"
              value={person.lastName}
              onChange={(e) => update("lastName", e.target.value)}
              maxLength={100}
            />
            <Input
              label="Telefonnummer"
              hint="freiwillig"
              type="tel"
              autoComplete="tel"
              value={person.phone}
              onChange={(e) => update("phone", e.target.value)}
            />
            <Input
              label="Signal-Nutzername"
              hint="freiwillig"
              placeholder="z.B. name.123"
              value={person.signalName}
              onChange={(e) => update("signalName", e.target.value)}
            />
          </div>
        </>
      ) : (
        <Input
          label="Vor- und Nachname"
          name="name"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          minLength={2}
          maxLength={100}
        />
      )}
      <ConsentCheckbox checked={consent} onChange={setConsent} />
      {error && <FormError>{error}</FormError>}
      <Button type="submit" loading={saving} className="w-full sm:w-auto">
        Konto anlegen
      </Button>
    </form>
  );
}
