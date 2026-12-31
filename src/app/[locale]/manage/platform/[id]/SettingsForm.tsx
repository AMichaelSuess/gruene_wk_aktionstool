"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import Dialog, { DialogActions } from "@/components/ui/Dialog";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import { toast } from "@/components/ui/Toaster";
import { readJson, type ErrorBody, type SavedSettings, type Settings } from "@/lib/api";
import { settingsSections, type Field, type FieldName } from "./fields";
import LoadingText from "@/components/ui/LoadingText";
import TextLink from "@/components/ui/TextLink";

type Form = Partial<Record<FieldName, string>>;
type District = Settings["districts"][number];

/** Every setting as the text of its input; "" = empty, the default applies. Districts and further addresses are one line each */
function toForm({ settings, districts, addresses }: Settings): Form {
  const [mainAddress = "", ...otherAddresses] = addresses.map(({ hostname }) => hostname);
  const texts = Object.entries(settings).map(([name, value]) => [name, Array.isArray(value) ? value.join("\n") : value === null ? "" : String(value)]);
  return {
    ...(Object.fromEntries(texts) as Form),
    districts: districts.map(({ number, name }) => `${number} ${name}`).join("\n"),
    mainAddress,
    otherAddresses: otherAddresses.join("\n"),
  };
}

const linesOf = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

/** "1 Zentrum" → its number and name; null for a line that lacks one of them or has a name of one letter */
function readDistrict(line: string): District | null {
  const match = /^0*([1-9]\d*)[\s.:;,)–-]+(\S.*\S)$/.exec(line);
  return match && { number: Number(match[1]), name: match[2] };
}

function fromForm({ name, kind }: Field, text: string) {
  if (name === "districts") return linesOf(text).map(readDistrict);
  if (kind === "lines") return text.split(/\s+/).filter(Boolean);
  return name === "showDistrictNumbers" && text ? text === "true" : text.trim() || null;
}

interface SettingsFormProps {
  /** ID of the chapter */
  chapterId: string;
  /** While the chapter is being set up, required settings may stay empty */
  draft: boolean;
  /** The page was opened at an address of this chapter */
  current: boolean;
  /** `goLive`: the draft is complete, and the person wants to take it live */
  onSaved: (goLive: boolean) => Promise<void>;
}

/** The settings of a chapter, its districts and addresses */
export default function SettingsForm({ chapterId, draft, current, onSaved }: SettingsFormProps) {
  const t = useTranslations();
  const { apiErrorText, issueText } = useErrorText();
  const endpoint = `/api/platform/chapters/${chapterId}/settings`;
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
  // Where the map search found the city that was just saved: another place may have the same name
  const [place, setPlace] = useState<string | null>(null);
  // What a change of the addresses means; saved only after the person has read it
  const [warnings, setWarnings] = useState<string[]>([]);

  useEffect(() => {
    fetch(endpoint)
      .then(async (res) => {
        if (!res.ok) return setLoadError(true);
        const data = await readJson<Settings>(res);
        setLoaded(data);
        setForm(toForm(data));
      })
      .catch(() => setLoadError(true));
  }, [endpoint]);

  function updateForm(name: FieldName, value: string) {
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors(({ [name]: _, ...others }) => others);
    if (name === "geocodingCity") setPlace(null);
  }

  function showFieldErrors(errors: Record<string, string>) {
    setFieldErrors(errors);
    setError(t("manage.chapter.notSaved", { fields: Object.keys(errors).map((name) => fieldLabels[name] ?? name).join(", ") }));
  }

  /** Links that people already have depend on the addresses of a chapter that was live */
  function addressWarnings({ addresses }: Settings): string[] {
    const main = form.mainAddress?.trim() ?? "";
    const kept = [main, ...linesOf(form.otherAddresses ?? "")];
    const removed = addresses.filter(({ hostname }) => !kept.includes(hostname));
    return [
      ...(main !== addresses.at(0)?.hostname ? [t("manage.platform.domains.primaryText", { address: main })] : []),
      ...removed.map(({ hostname }) => t("manage.platform.domains.removeText", { address: hostname })),
    ];
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!loaded) return;
    setError("");
    setFieldErrors({});
    const wrongLine = linesOf(form.districts ?? "").find((line) => !readDistrict(line));
    if (wrongLine) return showFieldErrors({ districts: t("manage.chapter.invalidDistrict", { line: wrongLine }) });

    const found = draft ? [] : addressWarnings(loaded);
    if (found.length > 0) return setWarnings(found);
    void save((e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "goLive");
  }

  async function save(goLive = false) {
    setWarnings([]);
    setSaving(true);
    try {
      const res = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(fields.map((field) => [field.name, fromForm(field, form[field.name] ?? "")]))),
      });
      if (res.ok) {
        const saved = await readJson<SavedSettings>(res);
        setLoaded(saved);
        setForm(toForm(saved));
        setPlace(saved.place);
        toast.success(t("manage.chapter.saved"));
        // The old address now leads to the new one, where the person has to log in again
        const [main] = saved.addresses;
        if (current && main.hostname !== loaded?.addresses.at(0)?.hostname) return window.location.assign(new URL(`/manage/platform/${chapterId}`, main.origin));
        await onSaved(goLive);
        // Name, design and district labels come from the root layout
        router.refresh();
      } else {
        const data = await readJson<ErrorBody>(res);
        const issues = data.issues ?? [];
        if (issues.length > 0) {
          showFieldErrors(Object.fromEntries(issues.map((issue) => [issue.field.split(".")[0], issueText(issue, { labels: fieldLabels })])));
        } else {
          setError(apiErrorText(data, t("manage.chapter.saveFailed")));
        }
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

  function mustFill(field: Field): boolean {
    if (field.required === "dpo") return loaded!.defaults.dpoName === null || fields.some(({ name }) => name.startsWith("dpo") && form[name]?.trim());
    // Nothing to fall back on: the setting has to stay filled in
    return field.required || (!field.optional && defaultText(field) === null);
  }

  function renderField(field: Field) {
    const { name, label, hint, kind, options } = field;
    const standard = defaultText(field);
    const required = mustFill(field);
    const hintId = hint && `${name}-hint`;
    const props = {
      id: name,
      value: form[name] ?? "",
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => updateForm(name, e.target.value),
      required,
      error: fieldErrors[name],
      hintId,
    };
    const fieldLabel = required ? `${label} *` : label;
    const placeholder = standard ?? undefined;
    return (
      <div key={name} className={field.wide ? "sm:col-span-2" : ""}>
        {options ? (
          // As high as an Input, which it stands next to
          <Select {...props} label={label} options={[{ value: "", label: t("manage.chapter.standard", { value: standard ?? "" }) }, ...options]} />
        ) : kind === "lines" ? (
          <Textarea {...props} label={fieldLabel} rows={name === "districts" ? 8 : undefined} placeholder={placeholder} />
        ) : (
          <Input {...props} label={fieldLabel} placeholder={placeholder} type={kind ?? "text"} />
        )}
        {/* Below, unlike in other forms: above, hints of different length would shift the fields next to each other */}
        {hint && <p id={hintId} className="mt-1 text-xs text-gray-500">{hint}</p>}
        {!options && standard !== null && !form[name] && <p className="mt-1 text-sm text-gray-600">{t("manage.chapter.standardApplies", { value: standard })}</p>}
        {name === "geocodingCity" && place && <p className="mt-1 text-sm font-bold text-ink">{t("manage.chapter.placeFound", { place })}</p>}
        {name === "fullName" && !draft && form.fullName !== loaded!.settings.fullName && (
          <p className="mt-1 text-sm font-bold text-ink">
            {t("manage.chapter.nameInConsent")}
          </p>
        )}
      </div>
    );
  }

  if (loadError) return <FormError>{t("manage.chapter.loadFailed")}</FormError>;
  if (!loaded) return <LoadingText>{t("manage.chapter.loading")}</LoadingText>;
  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-6">
        <p className="text-sm text-gray-700">{t(draft ? "manage.chapter.requiredInDraft" : "manage.chapter.required")}</p>
        {sections.map(({ title, description, fields }) => (
          <Card key={title}>
            <CardHeader>
              <CardTitle>{title}</CardTitle>
              {description && <p className="mt-1 text-sm text-gray-600">{description}</p>}
            </CardHeader>
            <div className="grid grid-cols-1 sm:grid-cols-2 items-start gap-4">{fields.map(renderField)}</div>
            {fields.some(({ name }) => name === "mainAddress") && loaded.addresses.length > 0 && (
              <div className="mt-4 text-sm text-gray-700">
                <p>{t("manage.platform.domains.check")}</p>
                <ul className="mt-1 space-y-1">
                  {loaded.addresses.map(({ hostname, origin }) => (
                    <li key={hostname}>
                      {/* Answers at every address that leads to this server, also at that of a draft */}
                      <TextLink href={`${origin}/api/health`} target="_blank" rel="noopener noreferrer" strong className="break-all">{hostname}</TextLink>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        ))}

        {error && <FormError>{error}</FormError>}
        {draft ? (
          <div className="flex flex-wrap gap-3">
            {/* Only going live needs every required field */}
            <Button type="submit" variant="outline" formNoValidate loading={saving}>{t("manage.chapter.saveDraft")}</Button>
            <Button type="submit" value="goLive" disabled={saving}>{t("manage.platform.goLive")}</Button>
          </div>
        ) : (
          <Button type="submit" loading={saving}>{t("manage.chapter.save")}</Button>
        )}
      </form>
      {/* Outside of the form, which its buttons would send */}
      <Dialog open={warnings.length > 0} onClose={() => setWarnings([])} title={t("manage.platform.domains.title")}>
        <div className="mb-6 text-gray-700 space-y-3 break-words">{warnings.map((text) => <p key={text}>{text}</p>)}</div>
        <DialogActions>
          <Button type="button" variant="secondary" onClick={() => setWarnings([])}>{t("common.cancel")}</Button>
          <Button type="button" onClick={() => void save()}>{t("manage.chapter.save")}</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
