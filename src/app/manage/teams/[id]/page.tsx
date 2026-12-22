"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import { DISTRICT_LABEL, formatDistrictWithLabel } from "@/lib/wahlkreis-label";
import { readJson, type AdminTeam, type District, type ErrorBody } from "@/lib/api";
import { apiErrorText, TEAM_LABELS } from "@/lib/error-text";
import PageHeader from "@/components/PageHeader";

export default function EditTeamPage({ params }: { params: Promise<{ id: string }> }) {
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
            label={`${DISTRICT_LABEL} (optional)`}
            value={form.districtId}
            onChange={(e) => setForm({ ...form, districtId: e.target.value })}
            options={districts.map((w) => ({ value: w.id, label: formatDistrictWithLabel(w, DISTRICT_LABEL) }))}
            placeholder="– Bezirksweit –"
          />

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-600 rounded-lg p-3 text-sm">
              {error}
            </div>
          )}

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
