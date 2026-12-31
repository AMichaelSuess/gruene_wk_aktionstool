"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { useRouter } from "@/i18n/navigation";
import { useChapter } from "@/components/ChapterProvider";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import { readJson, type ErrorBody } from "@/lib/api";
import { CONSENT_VERSIONS } from "@/lib/consent";
import ConsentCheckbox from "./ConsentCheckbox";
import { logInWithLink, VOLUNTEER_START_PAGE } from "./linkLogin";
import Notice from "@/components/ui/Notice";

interface JoinFormProps {
  email: string;
  token: string;
  /** Asks what the link is good for now: after joining, some people still need their password */
  onRejected: () => Promise<unknown>;
}

/** For someone with an account from another chapter. Nothing changes before the button is pressed. */
export default function JoinForm({ email, token, onRejected }: JoinFormProps) {
  const locale = useLocale();
  const t = useTranslations();
  const { fullName } = useChapter();
  const { apiErrorText } = useErrorText();
  const router = useRouter();
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/accounts/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...(consent ? { consent: CONSENT_VERSIONS[locale] } : {}) }),
      });
      if (!res.ok) {
        const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
        setError(apiErrorText(data, t("login.join.failed")));
        if (res.status === 404) await onRejected();
      } else if (await logInWithLink(token)) {
        router.push(VOLUNTEER_START_PAGE);
        router.refresh();
        return;
      } else {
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
        {t.rich("login.join.intro", {
          email,
          chapter: fullName,
          strong: (text) => <strong className="wrap-anywhere">{text}</strong>,
        })}
      </p>
      <Notice>
          <p>
        {t.rich("login.join.other", { strong: (text) => <strong>{text}</strong> })}
      </p>
        </Notice>
      <ConsentCheckbox checked={consent} onChange={setConsent} />
      {error && <FormError>{error}</FormError>}
      <Button type="submit" loading={saving} className="w-full">
        {t("login.join.submit")}
      </Button>
    </form>
  );
}
