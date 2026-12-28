"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { useSession } from "next-auth/react";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import Select from "@/components/ui/Select";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import ExcelUpload from "@/components/ExcelUpload";
import { useLabels } from "@/components/useLabels";
import { DESCRIPTION_MAX } from "@/lib/description";
import { districtIdForApi } from "@/lib/labels";
import TeamSelection from "@/components/TeamSelection";
import PageHeader from "@/components/PageHeader";
import TodayNotice from "@/components/TodayNotice";
import { warnWithoutMapPoint } from "@/components/warnWithoutMapPoint";
import { readJson, type District, type ErrorBody, type SavedAction, type Team } from "@/lib/api";

export default function NewActionPage() {
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  const { categoryOptions, districtOptions, districtWords } = useLabels();
  const router = useRouter();
  const { data: session } = useSession();
  const [districts, setDistricts] = useState<District[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"manual" | "excel">("manual");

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
  // null = nothing selected yet (then the preselection below applies)
  const [chosenTeamIds, setTeamIds] = useState<string[] | null>(null);

  useEffect(() => {
    fetch("/api/districts")
      .then((r) => readJson<District[]>(r))
      .then(setDistricts);
  }, []);

  const ownTeamIds = session?.user.teamIds;
  const isAdmin = session?.user.role === "ADMIN";

  useEffect(() => {
    fetch("/api/teams")
      .then((r) => readJson<Team[]>(r))
      .then((data) => setTeams(data));
  }, []);

  // Experts with exactly one team: their own team is preselected
  const teamIds =
    chosenTeamIds ?? (!isAdmin && ownTeamIds?.length === 1 ? [ownTeamIds[0]] : []);

  function updateForm(field: keyof typeof form, value: string) {
    setForm({ ...form, [field]: value });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    if (!isAdmin && teams.length > 0 && teamIds.length === 0) {
      setError(t("manage.chooseTeam"));
      setLoading(false);
      return;
    }

    const body = {
      ...form,
      districtId: districtIdForApi(form.districtId),
      teamIds,
      maxParticipants: form.maxParticipants ? parseInt(form.maxParticipants) : null,
    };

    const res = await fetch("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      warnWithoutMapPoint(t, await readJson<SavedAction>(res));
      router.push("/manage/actions");
    } else {
      const data = await readJson<ErrorBody>(res);
      setError(apiErrorText(data, t("manage.createFailed")));
    }
    setLoading(false);
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title={t("manage.actions.new")} />

      {/* Tab Toggle */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setTab("manual")}
          className={`rounded-button px-4 py-2 font-bold text-sm case-ui tracking-ui border-ui border-line transition-all ${
            tab === "manual"
              ? "bg-primary text-white shadow-ui-sm"
              : "bg-white text-ink shadow-ui hover:shadow-ui-sm hover:press-sm hover:bg-hover"
          }`}
        >
          {t("manage.actions.manual")}
        </button>
        <button
          onClick={() => setTab("excel")}
          className={`rounded-button px-4 py-2 font-bold text-sm case-ui tracking-ui border-ui border-line transition-all ${
            tab === "excel"
              ? "bg-primary text-white shadow-ui-sm"
              : "bg-white text-ink shadow-ui hover:shadow-ui-sm hover:press-sm hover:bg-hover"
          }`}
        >
          {t("manage.import.title")}
        </button>
      </div>

      {tab === "manual" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("manage.actions.createTitle")}</CardTitle>
          </CardHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label={t("fields.title")}
              value={form.title}
              onChange={(e) => updateForm("title", e.target.value)}
              required
              placeholder={t("manage.actions.titlePlaceholder")}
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
            <TodayNotice date={form.date} />

            <Input
              label={t("fields.address")}
              value={form.address}
              onChange={(e) => updateForm("address", e.target.value)}
              required
              placeholder={t("manage.actions.addressPlaceholder")}
            />

            <Select
              label={districtWords.singular}
              value={form.districtId}
              onChange={(e) => updateForm("districtId", e.target.value)}
              options={districtOptions(districts)}
              placeholder={t("manage.pleaseChoose")}
            />

            <Select
              label={t("manage.actionType")}
              value={form.category}
              onChange={(e) => updateForm("category", e.target.value)}
              options={categoryOptions}
              placeholder={t("manage.pleaseChoose")}
              required
            />

            <TeamSelection
              teams={teams}
              value={teamIds}
              onChange={setTeamIds}
              ownTeamIds={ownTeamIds}
              isAdmin={isAdmin}
            />

            <div className="border-t-ui border-line pt-4 mt-4">
              <h3 className="font-headline font-bold case-ui tracking-ui text-ink mb-3">{t("manage.contactPerson")}</h3>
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

            <Input
              label={t("manage.optional", { label: t("fields.maxParticipants") })}
              type="number"
              value={form.maxParticipants}
              onChange={(e) => updateForm("maxParticipants", e.target.value)}
              min="1"
              placeholder={t("manage.actions.unlimited")}
            />

            {error && <FormError>{error}</FormError>}

            <div className="flex flex-wrap gap-3">
              <Button type="submit" loading={loading}>
                {t("manage.actions.submit")}
              </Button>
              <Button variant="ghost" type="button" onClick={() => router.back()}>
              {t("common.cancel")}
            </Button>
            </div>
          </form>
        </Card>
      ) : (
        <ExcelUpload
          teams={teams}
          teamIds={teamIds}
          onTeamIdsChange={setTeamIds}
          ownTeamIds={ownTeamIds}
          isAdmin={isAdmin}
        />
      )}
    </div>
  );
}
