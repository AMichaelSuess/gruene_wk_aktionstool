import { useTranslations } from "next-intl";
import type { PlatformChapter } from "@/lib/api";
import { settingsSections } from "./[id]/fields";

/** What has to be done before the chapter can go live */
export function MissingList({ chapter: { missing } }: { chapter: PlatformChapter }) {
  const t = useTranslations();
  const labels: Record<string, string> = Object.fromEntries(settingsSections(t).flatMap(({ fields }) => fields.map(({ name, label }) => [name, label])));
  const todo = [
    ...(missing.settings.length > 0 ? [t("manage.platform.missing.settings", { fields: missing.settings.map((field) => labels[field] ?? field).join(", ") })] : []),
    ...(["domain", "districts", "operator"] as const).filter((key) => missing[key]).map((key) => t(`manage.platform.missing.${key}`)),
  ];
  return (
    <div className="text-sm text-ink">
      <p className="font-bold">{t("manage.platform.missing.title")}</p>
      <ul className="mt-1 list-disc pl-5 space-y-1">
        {todo.map((text) => <li key={text}>{text}</li>)}
      </ul>
    </div>
  );
}
