"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "@/i18n/navigation";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import { CONSENT_VERSIONS } from "@/lib/consent";
import ConsentCheckbox from "./ConsentCheckbox";
import FixedAddress from "./FixedAddress";
import Checkbox from "@/components/ui/Checkbox";

const START_PAGE = "/manage/actions";

interface PasswordFormProps {
  email: string;
  /** From the login link; without it, the browser must be trusted for the address */
  token?: string;
  /** Has not agreed to having an account yet */
  needsConsent: boolean;
  /** Called after a rejected login; false if the form can't be used any more */
  stillUsable?: () => Promise<boolean>;
}

/** Second step of the login: the password for an address that is already confirmed */
export default function PasswordForm({ email, token, needsConsent, stillUsable }: PasswordFormProps) {
  const locale = useLocale();
  const t = useTranslations();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [trustBrowser, setTrustBrowser] = useState(false);
  const [consent, setConsent] = useState(false);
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
        ...(consent ? { consent: CONSENT_VERSIONS[locale] } : {}),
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
        t("login.password.failed")
      );
    } catch {
      setError(t("common.error"));
    }
    setLoading(false);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FixedAddress label={t("login.loggingInAs")} email={email} />
      <Input
        label={t("fields.password")}
        type="password"
        name="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        autoFocus
        autoComplete="current-password"
      />

      {token && (
        <Checkbox
          label={t("login.password.trust")}
          hint={t("login.password.trustHint")}
          checked={trustBrowser}
          onChange={(e) => setTrustBrowser(e.target.checked)}
        />
      )}

      {needsConsent && <ConsentCheckbox checked={consent} onChange={setConsent} />}

      {error && <FormError>{error}</FormError>}

      <Button type="submit" loading={loading} className="w-full">
        {t("login.title")}
      </Button>

      <p className="text-sm text-gray-600">
        {t("login.password.forgotten")}
      </p>
    </form>
  );
}
