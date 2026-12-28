"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "@/i18n/navigation";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import { CONSENT_VERSION } from "@/lib/consent";
import ConsentCheckbox from "./ConsentCheckbox";
import { logInWithLink, VOLUNTEER_START_PAGE } from "./linkLogin";

interface LinkLoginFormProps {
  email: string;
  token: string;
  /** Has not agreed to having an account yet, e.g. a former expert */
  needsConsent: boolean;
  /** Called after a rejected login: asks what the link is good for now */
  onRejected: () => Promise<unknown>;
}

/** Login of volunteers: the link is enough, but only a click logs in, because mail scanners open links */
export default function LinkLoginForm({ email, token, needsConsent, onRejected }: LinkLoginFormProps) {
  const router = useRouter();
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (await logInWithLink(token, consent ? CONSENT_VERSION : undefined)) {
        router.push(VOLUNTEER_START_PAGE);
        router.refresh();
        return;
      }
      await onRejected();
      setError("Die Anmeldung hat nicht geklappt. Bitte versuche es noch einmal.");
    } catch {
      setError("Ein Fehler ist aufgetreten. Bitte versuche es erneut.");
    }
    setLoading(false);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-ink">
        Du meldest dich an als <strong className="block wrap-anywhere">{email}</strong>
      </p>
      {needsConsent && <ConsentCheckbox checked={consent} onChange={setConsent} />}
      {error && <FormError>{error}</FormError>}
      <Button type="submit" loading={loading} className="w-full">
        Jetzt anmelden
      </Button>
      <p className="text-sm text-gray-600">
        Du bleibst auf diesem Gerät 7 Tage angemeldet. An einem gemeinsam genutzten Computer melde dich bitte danach
        wieder ab.
      </p>
    </form>
  );
}
