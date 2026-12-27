"use client";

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
export function contactErrors(values: ContactValues): ContactErrors {
  const errors: ContactErrors = {};
  if (values.firstName.trim().length < 2) errors.firstName = "Vorname muss mindestens 2 Zeichen lang sein";
  if (values.lastName.trim().length < 2) errors.lastName = "Nachname muss mindestens 2 Zeichen lang sein";
  if (!values.phone && !values.signalName) {
    errors.phone = "Bitte gib eine Telefonnummer oder einen Signal-Nutzernamen an";
  } else if (values.phone && !PHONE_REGEX.test(values.phone)) {
    errors.phone = "Bitte gib eine gültige Telefonnummer ein";
  } else if (values.signalName && !SIGNAL_REGEX.test(values.signalName)) {
    errors.signalName = "Bitte gib deinen Signal-Nutzernamen ein (Format: name.123)";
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
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <Input
        label="Vorname"
        hint="Pflichtfeld"
        value={values.firstName}
        onChange={(e) => onChange("firstName", e.target.value)}
        error={errors.firstName}
      />
      <Input
        label="Nachname"
        hint="Pflichtfeld"
        value={values.lastName}
        onChange={(e) => onChange("lastName", e.target.value)}
        error={errors.lastName}
      />
    </div>
  );
}

export function PhoneSignalFields({ values, errors, onChange }: FieldsProps) {
  return (
    <>
      {!errors.phone && (
        <p className="text-sm font-bold text-info mt-1">
          Bitte gib mindestens eine Telefonnummer <span className="case-ui font-black">ODER</span> einen Signal-Nutzernamen an.
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Telefonnummer"
          hint="Alternativ Signal-Nutzername"
          type="tel"
          value={values.phone}
          onChange={(e) => onChange("phone", e.target.value)}
          error={errors.phone}
        />
        <Input
          label="Signal-Nutzername"
          hint="Alternativ Telefonnummer"
          value={values.signalName}
          onChange={(e) => onChange("signalName", e.target.value)}
          placeholder="z.B. name.123"
          error={errors.signalName}
        />
      </div>
    </>
  );
}
