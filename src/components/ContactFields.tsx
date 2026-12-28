"use client";

import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/messages";
import Input from "@/components/ui/Input";

/** Name and contact details of a signup, in the signup form and in "Meine Anmeldungen" */
export interface ContactValues {
  firstName: string;
  lastName: string;
  phone: string;
  signalName: string;
}
export type ContactErrors = Partial<Record<keyof ContactValues, string>>;

const PHONE_REGEX = /^[\d\s+\-()\/]{6,20}$/;
const SIGNAL_REGEX = /^[a-zA-Z0-9_]{2,32}\.\d+$/;

/** What is missing or wrong, by field. The server checks it again (src/lib/validators.ts) */
export function contactErrors(t: Translate, values: ContactValues): ContactErrors {
  const errors: ContactErrors = {};
  if (values.firstName.trim().length < 2) errors.firstName = t("validation.rules.tooShort", { label: t("fields.firstName"), limit: 2 });
  if (values.lastName.trim().length < 2) errors.lastName = t("validation.rules.tooShort", { label: t("fields.lastName"), limit: 2 });
  if (!values.phone && !values.signalName) {
    errors.phone = t("validation.rules.phoneOrSignal");
  } else if (values.phone && !PHONE_REGEX.test(values.phone)) {
    errors.phone = t("validation.rules.invalidPhone");
  } else if (values.signalName && !SIGNAL_REGEX.test(values.signalName)) {
    errors.signalName = t("validation.rules.invalidSignalName");
  }
  return errors;
}

/** The errors that are left after a field was changed: its own is gone, and phone and Signal name share one */
export function withoutErrorOf(errors: ContactErrors, field: string): ContactErrors {
  const rest = { ...errors };
  delete rest[field as keyof ContactValues];
  if (field === "signalName") delete rest.phone;
  return rest;
}

interface FieldsProps {
  values: ContactValues;
  errors: ContactErrors;
  onChange: (field: keyof ContactValues, value: string) => void;
}

export function NameFields({ values, errors, onChange }: FieldsProps) {
  const t = useTranslations();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Input
        label={t("fields.firstName")}
        hint={t("common.required")}
        value={values.firstName}
        onChange={(e) => onChange("firstName", e.target.value)}
        error={errors.firstName}
      />
      <Input
        label={t("fields.lastName")}
        hint={t("common.required")}
        value={values.lastName}
        onChange={(e) => onChange("lastName", e.target.value)}
        error={errors.lastName}
      />
    </div>
  );
}

export function PhoneSignalFields({ values, errors, onChange }: FieldsProps) {
  const t = useTranslations();
  return (
    <>
      {!errors.phone && (
        <p className="text-sm font-bold text-info mt-1">
          {t.rich("shared.contact.phoneOrSignal", { strong: (text) => <span className="case-ui font-black">{text}</span> })}
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label={t("fields.phone")}
          hint={t("shared.contact.phoneHint")}
          type="tel"
          value={values.phone}
          onChange={(e) => onChange("phone", e.target.value)}
          error={errors.phone}
        />
        <Input
          label={t("fields.signalName")}
          hint={t("shared.contact.signalHint")}
          value={values.signalName}
          onChange={(e) => onChange("signalName", e.target.value)}
          placeholder={t("shared.contact.signalPlaceholder")}
          error={errors.signalName}
        />
      </div>
    </>
  );
}
