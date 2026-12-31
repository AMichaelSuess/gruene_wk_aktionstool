"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { useRouter } from "@/i18n/navigation";
import { signIn } from "next-auth/react";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import ButtonLink from "@/components/ui/ButtonLink";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import { readJson, type ErrorBody, type PasswordLinkInfo, type PasswordLinkRedeemed } from "@/lib/api";
import { CONSENT_VERSIONS } from "@/lib/consent";
import ConsentCheckbox from "../ConsentCheckbox";
import FixedAddress from "../FixedAddress";
import LoginCard, { LinkError, LinkLoading } from "../LoginCard";
import { useLinkLookup } from "../useLinkLookup";

const START_PAGE = "/manage/actions";

interface NewPasswordFormProps {
  email: string;
  token: string;
  /** Has not agreed to having an account yet */
  needsConsent: boolean;
  /** Called when the server refuses the link */
  onInvalid: () => Promise<unknown>;
}

function NewPasswordForm({ email, token, needsConsent, onInvalid }: NewPasswordFormProps) {
  const locale = useLocale();
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== repeated) {
      setError(t("login.setPassword.mismatch"));
      return;
    }
    setSaving(true);

    let loginToken: string;
    try {
      const res = await fetch("/api/password-links/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password, ...(consent ? { consent: CONSENT_VERSIONS[locale] } : {}) }),
      });
      if (!res.ok) {
        const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
        setError(apiErrorText(data, t("login.setPassword.failed")));
        setSaving(false);
        if (res.status === 404) await onInvalid();
        return;
      }
      loginToken = (await readJson<PasswordLinkRedeemed>(res)).loginToken;
    } catch {
      setError(t("common.error"));
      setSaving(false);
      return;
    }

    // The password is saved. If only the login fails, the normal one works.
    // redirectTo: see PasswordForm
    const result = await signIn("credentials", {
      token: loginToken,
      password,
      redirect: false,
      redirectTo: START_PAGE,
    }).catch(() => undefined);
    router.push(result && !result.error ? START_PAGE : "/login?passwordChanged=1");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FixedAddress label={t("login.setPassword.forAccount")} email={email} />
      <Input
        label={t("shared.newPassword")}
        hint={t("shared.newPasswordHint")}
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        minLength={12}
        autoFocus
      />
      <Input
        label={t("shared.repeatPassword")}
        type="password"
        autoComplete="new-password"
        value={repeated}
        onChange={(e) => setRepeated(e.target.value)}
        required
      />
      <p className="text-sm text-gray-600">
        {t("login.setPassword.advice")}
      </p>
      {needsConsent && <ConsentCheckbox checked={consent} onChange={setConsent} />}
      {error && <FormError>{error}</FormError>}
      <Button type="submit" loading={saving} className="w-full">
        {t("login.setPassword.submit")}
      </Button>
    </form>
  );
}

/** Page behind the link in an invitation or a password reset. Opening it changes nothing. */
export default function SetPasswordPage() {
  const t = useTranslations("login");
  const { token, lookup, lookAgain } = useLinkLookup<PasswordLinkInfo>("/api/password-links/lookup");

  if (!lookup) return <LinkLoading />;

  if (lookup.state === "ready") {
    return (
      <LoginCard title={t("setPassword.title")}>
        <NewPasswordForm
          key={token}
          email={lookup.data.email}
          token={token}
          needsConsent={lookup.data.needsConsent}
          onInvalid={lookAgain}
        />
      </LoginCard>
    );
  }

  if (lookup.state === "error") return <LinkError onRetry={lookAgain} />;

  return (
    <LoginCard title={t("linkExpired")}>
      <div className="space-y-4 text-ink">
        <p>
          {t.rich("setPassword.alreadyDone", { strong: (text) => <strong>{text}</strong> })}
        </p>
        <p>
          {t.rich("setPassword.severalEmails", { strong: (text) => <strong>{text}</strong> })}
        </p>
        <p>{t("setPassword.expired")}</p>
      </div>
      <ButtonLink href="/login" className="mt-6 w-full">
        {t("toLogin")}
      </ButtonLink>
    </LoginCard>
  );
}
