"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "@/i18n/navigation";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import { useChapter } from "@/components/ChapterProvider";
import { districtWords, formatDistrictWithLabel } from "@/lib/district-label";
import { readJson, type AdminTeam, type District, type ErrorBody } from "@/lib/api";
import { TEAM_LABELS } from "@/lib/error-text";
import PageHeader from "@/components/PageHeader";

export default function EditTeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { apiErrorText } = useErrorText();
  const chapter = useChapter();
  const { id } = use(params);
  const router = useRouter();
  const [districts, setDistricts] = useState<District[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: "",
    districtId: "",
  });

  useEffect(() => {
    Promise.all([
      fetch("/api/teams").then((r) => readJson<AdminTeam[]>(r)),
      fetch("/api/districts").then((r) => readJson<District[]>(r)),
    ]).then(([teams, dist]) => {
      const team = teams.find((t) => t.id === id);
      if (team) {
        setForm({
          name: team.name,
          districtId: team.district?.id ?? "",
        });
      }
      setDistricts(dist);
      setFetchLoading(false);
    });
  }, [id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const res = await fetch(`/api/teams/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: form.name, districtId: form.districtId || null }),
    });

    if (res.ok) {
      router.push("/manage/teams");
    } else {
      const data = await readJson<ErrorBody>(res);
      setError(apiErrorText(data, "Fehler beim Speichern", { labels: TEAM_LABELS }));
    }

    setLoading(false);
  }

  if (fetchLoading) {
    return <div className="text-gray-500">Lade Team...</div>;
  }

  return (
    <div className="max-w-xl">
      <PageHeader title="Team bearbeiten" />

      <Card>
        <CardHeader>
          <CardTitle>Team-Daten ändern</CardTitle>
        </CardHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Teamname"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
            minLength={2}
          />
          <Select
            label={`${districtWords(chapter).singular} (optional)`}
            value={form.districtId}
            onChange={(e) => setForm({ ...form, districtId: e.target.value })}
            options={districts.map((w) => ({ value: w.id, label: formatDistrictWithLabel(chapter, w, "singular") }))}
            placeholder="– Bezirksweit –"
          />

          {error && <FormError>{error}</FormError>}

          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={loading}>
              Speichern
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
