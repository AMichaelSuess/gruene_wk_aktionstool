"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import { DISTRICT_LABEL, formatDistrict } from "@/lib/wahlkreis-label";
import { readJson, type District, type ErrorBody } from "@/lib/api";
import { apiErrorText, TEAM_LABELS } from "@/lib/error-text";
import PageHeader from "@/components/PageHeader";

export default function NewTeamPage() {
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
            label={`${DISTRICT_LABEL} (optional)`}
            value={form.districtId}
            onChange={(e) => setForm({ ...form, districtId: e.target.value })}
            options={districts.map((dist) => ({
              value: dist.id,
              label: formatDistrict(dist),
            }))}
            placeholder="– Bezirksweit –"
          />

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-600 rounded-lg p-3 text-sm">
              {error}
            </div>
          )}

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
