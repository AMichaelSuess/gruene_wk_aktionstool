"use client";

import { useEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import { useChapter } from "@/components/ChapterProvider";
import { districtWords, formatDistrict } from "@/lib/district-label";
import { readJson, type District, type ErrorBody } from "@/lib/api";
import { TEAM_LABELS } from "@/lib/error-text";
import PageHeader from "@/components/PageHeader";

export default function NewTeamPage() {
  const { apiErrorText } = useErrorText();
  const chapter = useChapter();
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
      setError(apiErrorText(data, "Fehler beim Erstellen", { labels: TEAM_LABELS }));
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
            label={`${districtWords(chapter).singular} (optional)`}
            value={form.districtId}
            onChange={(e) => setForm({ ...form, districtId: e.target.value })}
            options={districts.map((dist) => ({
              value: dist.id,
              label: formatDistrict(chapter, dist),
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
