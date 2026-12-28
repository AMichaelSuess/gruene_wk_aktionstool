"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { useRouter } from "@/i18n/navigation";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import { CONSENT_VERSIONS } from "@/lib/consent";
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
  const locale = useLocale();
  const t = useTranslations("login");
  const common = useTranslations("common");
  const router = useRouter();
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (await logInWithLink(token, consent ? CONSENT_VERSIONS[locale] : undefined)) {
        router.push(VOLUNTEER_START_PAGE);
        router.refresh();
        return;
      }
      await onRejected();
      setError(t("failed"));
    } catch {
      setError(common("error"));
    }
    setLoading(false);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-ink">
        {t("loggingInAs")} <strong className="block wrap-anywhere">{email}</strong>
      </p>
      {needsConsent && <ConsentCheckbox checked={consent} onChange={setConsent} />}
      {error && <FormError>{error}</FormError>}
      <Button type="submit" loading={loading} className="w-full">
        {t("link.submit")}
      </Button>
      <p className="text-sm text-gray-600">
        {t("link.staysLoggedIn")}
      </p>
    </form>
  );
}
