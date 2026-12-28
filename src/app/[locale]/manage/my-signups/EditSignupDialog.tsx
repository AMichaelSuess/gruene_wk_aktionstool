"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import {
  contactErrors,
  NameFields,
  PhoneSignalFields,
  withoutErrorOf,
  type ContactErrors,
  type ContactValues,
} from "@/components/ContactFields";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import FormError from "@/components/ui/FormError";
import { readJson, type ErrorBody, type MySignup } from "@/lib/api";

interface EditSignupDialogProps {
  signup: MySignup;
  /** Whether there are other upcoming signups the change could apply to */
  hasOthers: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}

export default function EditSignupDialog({ signup, hasOthers, onClose, onDone }: EditSignupDialogProps) {
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  const [form, setForm] = useState<ContactValues>({
    firstName: signup.firstName,
    lastName: signup.lastName,
    phone: signup.phone ?? "",
    signalName: signup.signalName ?? "",
  });
  const [applyToAll, setApplyToAll] = useState(false);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function handleChange(field: keyof ContactValues, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => withoutErrorOf(prev, field));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const found = contactErrors(t, form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    const res = await fetch(`/api/me/signups/${signup.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, applyToAll }),
    }).catch(() => null);
    if (!res?.ok) {
      const data = res ? await readJson<ErrorBody>(res).catch((): ErrorBody => ({})) : {};
      setError(apiErrorText(data, t("manage.mySignups.editFailed")));
      setSaving(false);
      return;
    }
    onDone(t("manage.mySignups.edited"));
  }

  return (
    <Dialog open onClose={onClose} title={t("manage.mySignups.edit")}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <p className="font-bold text-ink break-words">{signup.action.title}</p>
        <NameFields values={form} errors={errors} onChange={handleChange} />
        <PhoneSignalFields values={form} errors={errors} onChange={handleChange} />
        {hasOthers && (
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={applyToAll}
              onChange={(e) => setApplyToAll(e.target.checked)}
              className="mt-0.5 w-5 h-5 shrink-0 accent-primary cursor-pointer"
            />
            <span className="text-sm text-ink">{t("manage.mySignups.applyToAll")}</span>
          </label>
        )}
        {error && <FormError>{error}</FormError>}
        <div className="flex flex-wrap gap-3 justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" loading={saving}>
            {t("common.save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
