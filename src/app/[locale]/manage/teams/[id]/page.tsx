"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "@/i18n/navigation";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import { useLabels } from "@/components/useLabels";
import { useTranslations } from "next-intl";
import { readJson, type AdminTeam, type District, type ErrorBody } from "@/lib/api";
import PageHeader from "@/components/PageHeader";
import LoadingText from "@/components/ui/LoadingText";

export default function EditTeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { apiErrorText } = useErrorText();
  const t = useTranslations();
  const { districtWords, formatDistrictWithLabel } = useLabels();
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
      setError(apiErrorText(data, t("manage.saveFailed"), { labels: { name: t("fields.teamName") } }));
    }

    setLoading(false);
  }

  if (fetchLoading) {
    return <LoadingText>{t("manage.teams.loadingOne")}</LoadingText>;
  }

  return (
    <div>
      <PageHeader title={t("manage.teams.edit")} />

      <Card>
        <CardHeader>
          <CardTitle>{t("manage.teams.details")}</CardTitle>
        </CardHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={t("fields.teamName")}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              minLength={2}
            />
            <Select
              label={t("manage.optional", { label: districtWords.singular })}
              value={form.districtId}
              onChange={(e) => setForm({ ...form, districtId: e.target.value })}
              options={districts.map((w) => ({ value: w.id, label: formatDistrictWithLabel(w, "singular") }))}
              placeholder={t("manage.teams.everywhereOption")}
            />
          </div>

          {error && <FormError>{error}</FormError>}

          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={loading}>
              {t("common.save")}
            </Button>
            <Button variant="ghost" type="button" onClick={() => router.back()}>
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
