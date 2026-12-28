"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import PageHeader from "@/components/PageHeader";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import { toast } from "@/components/ui/Toaster";
import { readJson, type ErrorBody, type Settings } from "@/lib/api";
import { OTHER_LANGUAGE, settingsSections, type Field, type FieldName } from "./fields";

type Form = Partial<Record<FieldName, string>>;

/** Every setting as the text of its input; "" = empty, the default applies */
function toForm(settings: Settings["settings"]): Form {
  return Object.fromEntries(
    Object.entries(settings).map(([name, value]) => [
      name,
      Array.isArray(value) ? value.join("\n") : value === null ? "" : String(value),
    ])
  );
}

function fromForm({ name, kind }: Field, text: string) {
  const value = text.trim();
  if (kind === "lines") return value.split(/\s+/).filter(Boolean);
  if (!value) return null;
  if (kind === "number") return Number(value);
  return name === "showDistrictNumbers" ? value === "true" : value;
}

export default function SettingsPage() {
  const t = useTranslations();
  const { apiErrorText, issueText } = useErrorText();
  const sections = useMemo(() => settingsSections(t), [t]);
  const fields = sections.flatMap((section) => section.fields);
  const fieldLabels = Object.fromEntries(fields.map(({ name, label }) => [name, label]));
  const router = useRouter();
  const [loaded, setLoaded] = useState<Settings | null>(null);
  const [form, setForm] = useState<Form>({});
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch("/api/chapter")
      .then(async (res) => {
        if (!res.ok) return setLoadError(true);
        const data = await readJson<Settings>(res);
        setLoaded(data);
        setForm(toForm(data.settings));
      })
      .catch(() => setLoadError(true));
  }, []);

  function updateForm(name: FieldName, value: string) {
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors(({ [name]: _, ...others }) => others);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!loaded) return;
    setSaving(true);
    setError("");
    setFieldErrors({});
    // Settings without a field on this page keep their value
    const body = { ...loaded.settings, ...Object.fromEntries(fields.map((field) => [field.name, fromForm(field, form[field.name] ?? "")])) };
    try {
      const res = await fetch("/api/chapter", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const settings = await readJson<Settings["settings"]>(res);
        setLoaded({ ...loaded, settings });
        setForm(toForm(settings));
        toast.success(t("manage.chapter.saved"));
        // Name, design and district labels come from the root layout
        router.refresh();
      } else {
        const data = await readJson<ErrorBody>(res);
        const issues = data.issues ?? [];
        setFieldErrors(
          Object.fromEntries(issues.map((issue) => [issue.field.split(".")[0], issueText(issue, { labels: fieldLabels })]))
        );
        setError(
          issues.length > 0
            ? t("manage.chapter.notSaved", {
                fields: [...new Set(issues.map(({ field }) => fieldLabels[field.split(".")[0]] ?? field))].join(", "),
              })
            : apiErrorText(data, t("manage.chapter.saveFailed"))
        );
      }
    } catch {
      setError(t("manage.chapter.saveFailedRetry"));
    }
    setSaving(false);
  }

  /** What applies while the field is empty, in the words of the page */
  function defaultText({ name, options }: Field): string | null {
    const value = name in loaded!.defaults ? loaded!.defaults[name as keyof Settings["defaults"]] : null;
    if (value === null) return null;
    return options?.find((option) => option.value === String(value))?.label ?? String(value);
  }

  function renderField(field: Field) {
    const { name, label, kind, options, required } = field;
    const otherLanguage = OTHER_LANGUAGE[name] && form[OTHER_LANGUAGE[name]]?.trim();
    const standard = otherLanguage || defaultText(field);
    // Nothing to fall back on: the setting has to stay filled in
    const mustFill = required || (!field.optional && standard === null);
    const props = {
      id: name,
      value: form[name] ?? "",
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => updateForm(name, e.target.value),
      required: mustFill && kind !== "lines",
      error: fieldErrors[name],
    };
    const fieldLabel = mustFill ? label : t("manage.optional", { label });
    const placeholder = standard ?? undefined;
    return (
      <div key={name} className={field.wide ? "sm:col-span-2" : ""}>
        {options ? (
          // As high as an Input, which it stands next to
          <Select {...props} label={label} hint={field.hint} className="min-h-[calc(2.6rem+2*var(--t-border))]" options={[{ value: "", label: t("manage.chapter.standard", { value: standard ?? "" }) }, ...options]} />
        ) : kind === "lines" || kind === "text-block" ? (
          <Textarea {...props} label={fieldLabel} hint={field.hint} placeholder={placeholder} />
        ) : (
          <Input
            {...props}
            label={fieldLabel}
            hint={field.hint}
            placeholder={placeholder}
            type={kind ?? "text"}
            step={kind === "number" ? (name === "mapZoom" ? 1 : "any") : undefined}
          />
        )}
        {!options && standard !== null && !form[name] && (
          <p className="mt-1 text-sm text-gray-600">{t(otherLanguage ? "manage.chapter.otherLanguageApplies" : "manage.chapter.standardApplies", { value: standard })}</p>
        )}
        {name === "fullName" && form.fullName !== loaded!.settings.fullName && (
          <p className="mt-1 text-sm font-bold text-ink">
            {t("manage.chapter.nameInConsent")}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title={t("manage.chapter.title")} description={t("manage.chapter.description")} />

      {loadError ? (
        <FormError>{t("manage.chapter.loadFailed")}</FormError>
      ) : !loaded ? (
        <div className="text-gray-500">{t("manage.chapter.loading")}</div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {sections.map(({ title, description, fields }) => (
            <Card key={title}>
              <CardHeader>
                <CardTitle>{title}</CardTitle>
                {description && <p className="mt-1 text-sm text-gray-600">{description}</p>}
              </CardHeader>
              <div className="grid grid-cols-1 sm:grid-cols-2 items-end gap-4">{fields.map(renderField)}</div>
            </Card>
          ))}

          {error && <FormError>{error}</FormError>}
          <Button type="submit" loading={saving}>
            {t("common.save")}
          </Button>
        </form>
      )}
    </div>
  );
}
