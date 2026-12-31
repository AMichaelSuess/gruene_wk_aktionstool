"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import {
  contactErrors,
  NameFields,
  PhoneSignalFields,
  withoutErrorOf,
  type ContactErrors,
} from "@/components/ContactFields";
import { readJson, type ErrorBody, type Me, type SignupResult } from "@/lib/api";
import type { ApiErrorCode } from "@/lib/api-errors";
import Checkbox from "@/components/ui/Checkbox";
import Notice from "@/components/ui/Notice";
import TextLink from "@/components/ui/TextLink";

/**
 * Shown on every success screen. The signup response deliberately does not say
 * whether someone was already registered (otherwise anyone could look that up).
 */
export function AlreadySignedUpNotice() {
  const t = useTranslations("signupForm");
  return <p className="text-ink mt-2">{t("alreadySignedUp")}</p>;
}

/**
 * On every success screen without a login. Like the notice above, the text is
 * the same whether or not the address has an account; only the email differs.
 */
export function AccountOffer() {
  const t = useTranslations("signupForm.accountOffer");
  return (
    <Notice title={t("title")} className="mt-6">
      <p className="text-base">{t("text")}</p>
    </Notice>
  );
}

/** Result for one action, as POST /api/signups returns it */
export interface SignupOutcome {
  actionId: string;
  success?: boolean;
  code?: ApiErrorCode;
}

/** Why a signup for an action failed, in words for the volunteer */
export function FailureText({ code }: { code: ApiErrorCode | undefined }) {
  const t = useTranslations("signupForm.failed");
  return t(code === "actionFull" || code === "actionUnavailable" ? code : "other");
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
  const locale = useLocale();
  const t = useTranslations();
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

    const found = contactErrors(t, form);
    setErrors(found);
    let hasError = Object.keys(found).length > 0;

    if (!form.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setEmailError(t("validation.rules.invalidEmail"));
      hasError = true;
    }
    if (!form.privacy) {
      setPrivacyError(t("validation.special.privacy"));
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
          locale,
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
        setError(apiErrorText(data, t("errors.signupFailed")));
      }
    } catch {
      setError(t("signupForm.connectionError"));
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
            label={t("signupForm.email")}
            hint={t("common.required")}
            type="email"
            value={form.email}
            onChange={(e) => updateForm("email", e.target.value)}
            error={emailError}
          />
        </div>

        <PhoneSignalFields values={form} errors={errors} onChange={updateForm} />

        {account && (
          <Checkbox
            label={t("signupForm.remember")}
            hint={t("signupForm.rememberHint")}
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
        )}

        <Checkbox
          id="privacy-consent"
          label={
            <>
              {t("signupForm.privacy")}{" "}
              <TextLink href="/privacy" target="_blank" strong>
                {t("signupForm.privacyPolicy")}
              </TextLink>
            </>
          }
          hint={t("common.required")}
          error={privacyError}
          checked={form.privacy}
          onChange={(e) => updateForm("privacy", e.target.checked)}
        />


        {error && <FormError>{error}</FormError>}

        <Button type="submit" loading={loading} size="lg" className="w-full sm:w-auto">
          {t("signupForm.submit")}
        </Button>
      </form>
    </div>
  );
}
