"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, use } from "react";
import { useRouter } from "@/i18n/navigation";
import { useSession } from "next-auth/react";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import Select from "@/components/ui/Select";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import { useLabels } from "@/components/useLabels";
import { DESCRIPTION_MAX } from "@/lib/description";
import { ALL_DISTRICTS_VALUE, districtIdForApi } from "@/lib/labels";
import TeamSelection from "@/components/TeamSelection";
import PageHeader from "@/components/PageHeader";
import TodayNotice from "@/components/TodayNotice";
import { warnWithoutMapPoint } from "@/components/warnWithoutMapPoint";
import {
  readJson,
  type ActionDetail,
  type District,
  type ErrorBody,
  type PublicActionDetail,
  type SavedAction,
  type Team,
} from "@/lib/api";
import LoadingText from "@/components/ui/LoadingText";

export default function EditActionPage({ params }: { params: Promise<{ id: string }> }) {
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  const { categoryOptions, districtOptions, districtWords } = useLabels();
  const { id } = use(params);
  const router = useRouter();
  const { data: session } = useSession();
  const isAdmin = session?.user.role === "ADMIN";
  const [districts, setDistricts] = useState<District[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Whoever only corrects the meeting point or similar on the day of the action does not need the notice
  const [previousDate, setPreviousDate] = useState("");

  const [form, setForm] = useState({
    title: "",
    description: "",
    date: "",
    startTime: "",
    endTime: "",
    address: "",
    districtId: "",
    category: "",
    contactName: "",
    contactEmail: "",
    contactPhone: "",
    maxParticipants: "",
  });

  useEffect(() => {
    Promise.all([
      // Without access to the action the route sends the public view, without contact details
      fetch(`/api/actions/${id}`).then((r) => readJson<ActionDetail | PublicActionDetail>(r)),
      fetch("/api/districts").then((r) => readJson<District[]>(r)),
      fetch("/api/teams").then((r) => readJson<Team[]>(r)),
    ]).then(([action, dist, tm]) => {
      setDistricts(dist);
      setTeams(tm);
      setTeamIds((action.teams ?? []).map((t) => t.id));
      setPreviousDate(action.date.split("T")[0]);
      setForm({
        title: action.title,
        description: action.description ?? "",
        date: action.date.split("T")[0],
        startTime: action.startTime,
        endTime: action.endTime,
        address: action.address,
        districtId: action.districtId ?? ALL_DISTRICTS_VALUE,
        category: action.category ?? "",
        contactName: action.contactName,
        contactEmail: "contactEmail" in action ? action.contactEmail : "",
        contactPhone: "contactPhone" in action ? action.contactPhone : "",
        maxParticipants: action.maxParticipants?.toString() || "",
      });
      setLoading(false);
    });
  }, [id]);

  function updateForm(field: keyof typeof form, value: string) {
    setForm({ ...form, [field]: value });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const body = {
      ...form,
      districtId: districtIdForApi(form.districtId),
      teamIds,
      maxParticipants: form.maxParticipants ? parseInt(form.maxParticipants) : null,
    };

    const res = await fetch(`/api/actions/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      warnWithoutMapPoint(t, await readJson<SavedAction>(res));
      router.push("/manage/actions");
    } else {
      const data = await readJson<ErrorBody>(res);
      setError(apiErrorText(data, t("manage.saveFailed")));
    }
    setSaving(false);
  }

  if (loading) {
    return <LoadingText>{t("manage.actions.loadingOne")}</LoadingText>;
  }

  return (
    <div>
      <PageHeader title={t("manage.actions.edit")} />

      <Card>
        <CardHeader>
          <CardTitle>{form.title}</CardTitle>
        </CardHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label={t("fields.title")}
            value={form.title}
            onChange={(e) => updateForm("title", e.target.value)}
            required
          />

          <Textarea
            label={t("fields.description")}
            hint={t("manage.actions.descriptionHint")}
            value={form.description}
            onChange={(e) => updateForm("description", e.target.value)}
            maxLength={DESCRIPTION_MAX}
            placeholder={t("manage.actions.descriptionPlaceholder")}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label={t("fields.date")}
              type="date"
              value={form.date}
              onChange={(e) => updateForm("date", e.target.value)}
              required
            />
            <Input
              label={t("fields.startTime")}
              type="time"
              value={form.startTime}
              onChange={(e) => updateForm("startTime", e.target.value)}
              required
            />
            <Input
              label={t("fields.endTime")}
              type="time"
              value={form.endTime}
              onChange={(e) => updateForm("endTime", e.target.value)}
              required
            />
          </div>

          {form.date !== previousDate && <TodayNotice date={form.date} />}

          <Input
            label={t("fields.address")}
            value={form.address}
            onChange={(e) => updateForm("address", e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label={districtWords.singular}
              value={form.districtId}
              onChange={(e) => updateForm("districtId", e.target.value)}
              options={districtOptions(districts)}
            />

            <Select
              label={t("manage.actionType")}
              value={form.category}
              onChange={(e) => updateForm("category", e.target.value)}
              options={categoryOptions}
              placeholder={t("manage.pleaseChoose")}
              required
            />
          </div>

          <TeamSelection
            teams={teams}
            value={teamIds}
            onChange={setTeamIds}
            ownTeamIds={session?.user.teamIds}
            isAdmin={isAdmin}
          />

          <div className="border-t-ui border-line pt-4 mt-4">
            <h3 className="font-bold text-gray-700 mb-3">{t("manage.contactPerson")}</h3>
            <div className="space-y-4">
              <Input
                label={t("fields.name")}
                value={form.contactName}
                onChange={(e) => updateForm("contactName", e.target.value)}
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label={t("shared.email")}
                  type="email"
                  value={form.contactEmail}
                  onChange={(e) => updateForm("contactEmail", e.target.value)}
                  required
                />
                <Input
                  label={t("manage.phone")}
                  type="tel"
                  value={form.contactPhone}
                  onChange={(e) => updateForm("contactPhone", e.target.value)}
                  required
                />
              </div>
              <p className="text-sm text-gray-600">
                {t("manage.actions.contactHint")}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={t("manage.optional", { label: t("fields.maxParticipants") })}
              type="number"
              value={form.maxParticipants}
              onChange={(e) => updateForm("maxParticipants", e.target.value)}
              min="1"
              placeholder={t("manage.actions.unlimited")}
            />
          </div>

          {error && <FormError>{error}</FormError>}

          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={saving}>
              {t("manage.actions.saveChanges")}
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
