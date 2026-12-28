"use client";

import { useEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import { useLabels } from "@/components/useLabels";
import { useTranslations } from "next-intl";
import { readJson, type District, type ErrorBody } from "@/lib/api";
import PageHeader from "@/components/PageHeader";

export default function NewTeamPage() {
  const { apiErrorText } = useErrorText();
  const t = useTranslations();
  const { districtWords, formatDistrict } = useLabels();
  const router = useRouter();
  const [districts, setDistricts] = useState<District[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", districtId: "" });

  useEffect(() => {
    fetch("/api/districts")
      .then((r) => readJson<District[]>(r))
      .then(setDistricts);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const res = await fetch("/api/teams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });

    if (res.ok) {
      router.push("/manage/teams");
    } else {
      const data = await readJson<ErrorBody>(res);
      setError(apiErrorText(data, "Fehler beim Erstellen", { labels: { name: t("fields.teamName") } }));
    }
    setLoading(false);
  }

  return (
    <div className="max-w-xl">
      <PageHeader title="Neues Team" />

      <Card>
        <CardHeader>
          <CardTitle>Team anlegen</CardTitle>
        </CardHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Teamname"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
          <Select
            label={`${districtWords.singular} (optional)`}
            value={form.districtId}
            onChange={(e) => setForm({ ...form, districtId: e.target.value })}
            options={districts.map((dist) => ({
              value: dist.id,
              label: formatDistrict(dist),
            }))}
            placeholder="– Bezirksweit –"
          />

          {error && <FormError>{error}</FormError>}

          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={loading}>
              Erstellen
            </Button>
            <Button variant="ghost" type="button" onClick={() => router.back()}>
              Abbrechen
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
