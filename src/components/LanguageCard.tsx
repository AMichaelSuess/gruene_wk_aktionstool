"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import Image from "next/image";
import { useEffect, useState } from "react";
import Card, { CardTitle } from "@/components/ui/Card";
import FormError from "@/components/ui/FormError";
import { toast } from "@/components/ui/Toaster";
import { usePathname, useRouter } from "@/i18n/navigation";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/locales";
import ChoiceGroup from "@/components/ui/ChoiceGroup";

// Files, because Windows shows no flag emojis
const FLAGS: Record<Locale, string> = { de: "/flags/de.svg", en: "/flags/en.svg" };

// The language that was just saved. Outside of the component, because the page is
// built anew in the other language, and the toast has to appear there.
let savedLocale: Locale | null = null;

function rememberSaved(locale: Locale) {
  savedLocale = locale;
}

/** Whether this language was just saved; true only once */
function wasJustSaved(locale: Locale): boolean {
  if (savedLocale !== locale) return false;
  savedLocale = null;
  return true;
}

/**
 * Chooses the language of pages and emails, on the account page. Every
 * language is always visible, under its own name.
 */
export default function LanguageCard() {
  const current = useLocale();
  const t = useTranslations("manage.language");
  const { update } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (wasJustSaved(current)) toast.success(t("saved"));
  }, [current, t]);

  async function handleChoose(locale: Locale) {
    setError(false);
    setSaving(true);
    try {
      const res = await fetch("/api/me/language", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale }),
      });
      if (!res.ok) throw new Error();
      // The session knows the language too, for addresses without one. With an argument: see the account page
      await update({});
      if (locale === current) toast.success(t("saved"));
      else {
        rememberSaved(locale);
        router.replace(pathname + window.location.search, { locale });
      }
    } catch {
      setError(true);
    }
    setSaving(false);
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <CardTitle>{t("title")}</CardTitle>
          <p className="mt-1 text-sm text-gray-600">{t("hint")}</p>
        </div>
        <ChoiceGroup
          label={t("title")}
          options={LOCALES.map((locale) => ({
            value: locale,
            label: LOCALE_NAMES[locale],
            lang: locale,
            icon: <Image src={FLAGS[locale]} alt="" width={30} height={18} unoptimized className="border border-line" />,
          }))}
          value={current}
          onChange={handleChoose}
          disabled={saving}
        />
      </div>
      {error && (
        <div className="mt-4">
          <FormError>{t("failed")}</FormError>
        </div>
      )}
    </Card>
  );
}
