"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "@/i18n/navigation";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import { useChapter } from "@/components/ChapterProvider";
import { useLabels } from "@/components/useLabels";
import { readJson, type AdminDistrict, type ErrorBody } from "@/lib/api";
import PageHeader from "@/components/PageHeader";

export default function EditDistrictPage({ params }: { params: Promise<{ id: string }> }) {
  const { apiErrorText } = useErrorText();
  const chapter = useChapter();
  const { districtWords: words } = useLabels();
  const { id } = use(params);
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: "",
    number: "",
  });
  const [counts, setCounts] = useState({ teams: 0, actions: 0 });

  useEffect(() => {
    fetch("/api/districts")
      .then((r) => readJson<AdminDistrict[]>(r))
      .then((data) => {
        const dist = data.find((w) => w.id === id);
        if (dist) {
          setForm({ name: dist.name, number: String(dist.number) });
          setCounts(dist._count);
        }
        setFetchLoading(false);
      });
  }, [id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const numberInt = parseInt(form.number, 10);
    if (isNaN(numberInt) || numberInt < 1) {
      setError("Nummer muss eine positive ganze Zahl sein");
      setLoading(false);
      return;
    }

    const res = await fetch(`/api/districts/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: form.name, number: numberInt }),
    });

    if (res.ok) {
      router.push("/manage/districts");
    } else {
      const data = await readJson<ErrorBody>(res);
      setError(apiErrorText(data, "Fehler beim Speichern"));
    }

    setLoading(false);
  }

  if (fetchLoading) {
    return <div className="text-gray-500">Lade {words.singular}...</div>;
  }

  return (
    <div className="max-w-xl">
      <PageHeader title={`${words.singular} bearbeiten`} />

      <Card>
        <CardHeader>
          <CardTitle>{words.singular}-Daten ändern</CardTitle>
        </CardHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            // Without visible numbers it only determines the order in filters and lists
            label={chapter.showDistrictNumbers ? "Nummer" : "Position in der Reihenfolge"}
            type="number"
            value={form.number}
            onChange={(e) => setForm({ ...form, number: e.target.value })}
            required
            min={1}
          />
          <Input
            label="Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
            minLength={2}
          />

          <div className="text-sm text-gray-600 border-t-ui border-line pt-3">
            <span className="mr-4">👥 {counts.teams} Teams</span>
            <span>📋 {counts.actions} Aktionen</span>
          </div>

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
