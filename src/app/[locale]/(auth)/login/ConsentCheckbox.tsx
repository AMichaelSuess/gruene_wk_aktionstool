"use client";

import { useChapter } from "@/components/ChapterProvider";
import { consentText } from "@/lib/consent";
import { useLocale, useTranslations } from "next-intl";
import Checkbox from "@/components/ui/Checkbox";
import TextLink from "@/components/ui/TextLink";

interface ConsentCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Consent to having an account (src/lib/consent.ts). Never ticked in advance. */
export default function ConsentCheckbox({ checked, onChange }: ConsentCheckboxProps) {
  const locale = useLocale();
  const t = useTranslations();
  const { fullName } = useChapter();
  return (
    <Checkbox
      label={consentText(locale, fullName)}
      hint={
        <>
          {t("login.consent.revoke")}{" "}
          {/* In a new tab, so the form stays open */}
          <TextLink href="/privacy" target="_blank" rel="noopener">
            {t("login.consent.more")}
          </TextLink>
        </>
      }
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      required
      requiredText={t("validation.special.consent")}
    />
  );
}
