"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { useRouter } from "@/i18n/navigation";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import { readJson, type AccountLinkInfo, type ErrorBody, type NewAccount } from "@/lib/api";
import { CONSENT_VERSIONS } from "@/lib/consent";
import ConsentCheckbox from "./ConsentCheckbox";
import { logInWithLink, VOLUNTEER_START_PAGE } from "./linkLogin";
import Notice from "@/components/ui/Notice";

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
  const locale = useLocale();
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  const router = useRouter();
  const [person, setPerson] = useState({
    firstName: details?.firstName ?? "",
    lastName: details?.lastName ?? "",
    phone: details?.phone ?? "",
    signalName: details?.signalName ?? "",
  });
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const update = (field: keyof typeof person, value: string) =>
    setPerson((prev) => ({ ...prev, [field]: value }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...person, locale, ...(consent ? { consent: CONSENT_VERSIONS[locale] } : {}) }),
      });
      if (!res.ok) {
        const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
        setError(apiErrorText(data, t("login.newAccount.failed")));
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
      setError(t("common.error"));
    }
    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-ink">
        {/* From the login page, the address may have a typo */}
        {!fromSignup && `${t("login.newAccount.none")} `}
        {t.rich("login.newAccount.intro", {
          email,
          strong: (text) => <strong className="wrap-anywhere">{text}</strong>,
        })}
      </p>
      {!fromSignup && (
        <Notice>
          <p>
          {t.rich("login.newAccount.staff", { strong: (text) => <strong>{text}</strong> })}
        </p>
        </Notice>
      )}
      {details && (
        <p className="text-ink">{t("login.newAccount.check")}</p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label={t("fields.firstName")}
          autoComplete="given-name"
          value={person.firstName}
          onChange={(e) => update("firstName", e.target.value)}
          required
          minLength={2}
          maxLength={100}
        />
        <Input
          label={t("fields.lastName")}
          autoComplete="family-name"
          value={person.lastName}
          onChange={(e) => update("lastName", e.target.value)}
          maxLength={100}
        />
        {/* Without a signup, only the name is asked for */}
        {details && (
          <>
            <Input
              label={t("fields.phone")}
              hint={t("shared.contact.optional")}
              type="tel"
              autoComplete="tel"
              value={person.phone}
              onChange={(e) => update("phone", e.target.value)}
            />
            <Input
              label={t("fields.signalName")}
              hint={t("shared.contact.optional")}
              placeholder={t("shared.contact.signalPlaceholder")}
              value={person.signalName}
              onChange={(e) => update("signalName", e.target.value)}
            />
          </>
        )}
      </div>
      <ConsentCheckbox checked={consent} onChange={setConsent} />
      {error && <FormError>{error}</FormError>}
      <Button type="submit" loading={saving} className="w-full sm:w-auto">
        {t("login.createAccount")}
      </Button>
    </form>
  );
}
