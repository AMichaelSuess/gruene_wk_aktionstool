"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import PageHeader from "@/components/PageHeader";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import { readJson, type ErrorBody, type NewChapter } from "@/lib/api";

export default function NewChapterPage() {
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  const router = useRouter();
  const [form, setForm] = useState({ fullName: "", shortName: "", hostname: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const labels = {
    fullName: t("manage.platform.fullName"),
    shortName: t("manage.platform.shortName"),
    hostname: t("manage.platform.address"),
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/platform/chapters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) return router.push(`/manage/platform/${(await readJson<NewChapter>(res)).id}`);
      setError(apiErrorText(await readJson<ErrorBody>(res), t("manage.createFailed"), { labels }));
    } catch {
      setError(t("manage.platform.actionFailed"));
    }
    setSaving(false);
  }

  const field = (name: keyof typeof form, hint: string) => (
    <Input id={name} label={`${labels[name]} *`} hint={hint} value={form[name]} onChange={(e) => setForm((prev) => ({ ...prev, [name]: e.target.value }))} required minLength={2} />
  );

  return (
    <div className="max-w-xl">
      <PageHeader title={t("manage.platform.createTitle")} description={t("manage.platform.createHint")} />
      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          {field("fullName", t("manage.platform.fullNameHint"))}
          {field("shortName", t("manage.platform.shortNameHint"))}
          {field("hostname", t("manage.platform.addressHint"))}
          {error && <FormError>{error}</FormError>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={saving}>{t("manage.create")}</Button>
            <Button variant="ghost" type="button" onClick={() => router.push("/manage/platform")}>{t("common.cancel")}</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
