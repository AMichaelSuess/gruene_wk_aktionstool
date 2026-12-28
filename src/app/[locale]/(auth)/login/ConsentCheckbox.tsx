"use client";

import { Link } from "@/i18n/navigation";
import { useChapter } from "@/components/ChapterProvider";
import FieldError from "@/components/ui/FieldError";
import { useFieldError } from "@/components/ui/useFieldError";
import { consentText } from "@/lib/consent";
import { useLocale, useTranslations } from "next-intl";

interface ConsentCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Consent to having an account (src/lib/consent.ts). Never ticked in advance. */
export default function ConsentCheckbox({ checked, onChange }: ConsentCheckboxProps) {
  const locale = useLocale();
  const t = useTranslations();
  const { fullName } = useChapter();
  const { message, errorId, fieldProps } = useFieldError<HTMLInputElement>({
    requiredText: t("validation.special.consent"),
    onChange: (e) => onChange(e.target.checked),
  });
  return (
    <div>
      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={checked}
          {...fieldProps}
          required
          className="mt-0.5 w-5 h-5 shrink-0 accent-primary cursor-pointer"
        />
        <span className="text-sm text-ink">{consentText(locale, fullName)}</span>
      </label>
      {message && (
        <div className="ml-8">
          <FieldError id={errorId}>{message}</FieldError>
        </div>
      )}
      <p className="mt-1 ml-8 text-sm text-gray-600">
        {t("login.consent.revoke")}{" "}
        {/* In a new tab, so the form stays open */}
        <Link href="/privacy" target="_blank" rel="noopener" className="text-primary underline">
          {t("login.consent.more")}
        </Link>
      </p>
    </div>
  );
}
