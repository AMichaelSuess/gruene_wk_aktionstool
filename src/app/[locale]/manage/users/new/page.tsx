"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { useLabels } from "@/components/useLabels";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";

import PageHeader from "@/components/PageHeader";
import { toast } from "@/components/ui/Toaster";
import { readJson, type CreatedUser, type ErrorBody, type Team } from "@/lib/api";
import { INVITATION_DAYS } from "@/lib/login-link-config";

export default function NewUserPage() {
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  const { roleLabel } = useLabels();
  const router = useRouter();
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    role: "EXPERT",
    teamIds: [] as string[],
  });

  useEffect(() => {
    fetch("/api/teams")
      .then((r) => readJson<Team[]>(r))
      .then(setTeams);
  }, []);

  function toggleTeam(teamId: string) {
    setForm((f) => ({
      ...f,
      teamIds: f.teamIds.includes(teamId)
        ? f.teamIds.filter((id) => id !== teamId)
        : [...f.teamIds, teamId],
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Admins are above the teams and get no team assignment
      body: JSON.stringify({ ...form, teamIds: form.role === "ADMIN" ? [] : form.teamIds }),
    });

    if (res.ok) {
      const user = await readJson<CreatedUser>(res);
      if (user.invitationSent) {
        toast.success(t("manage.users.invited", { name: user.name }));
      } else {
        toast.warning(t("manage.users.invitationFailed", { name: user.name }), {
          description: t("manage.users.invitationFailedHint"),
        });
      }
      router.push("/manage/users");
    } else {
      const data = await readJson<ErrorBody>(res);
      setError(apiErrorText(data, t("manage.createFailed")));
    }

    setLoading(false);
  }

  return (
    <div className="max-w-xl">
      <PageHeader title={t("manage.users.new")} />

      <Card>
        <CardHeader>
          <CardTitle>{t("manage.users.createTitle")}</CardTitle>
        </CardHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={t("fields.firstName")}
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              required
              minLength={2}
              maxLength={100}
            />
            <Input
              label={t("fields.lastName")}
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              maxLength={100}
            />
          </div>
          <Input
            label={t("shared.email")}
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
          <Select
            label={t("fields.role")}
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
            options={[
              { value: "EXPERT", label: roleLabel({ role: "EXPERT" }) },
              { value: "ADMIN", label: roleLabel({ role: "ADMIN" }) },
            ]}
          />

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              {t("fields.teams")}
            </label>
            {form.role === "ADMIN" ? (
              <p className="text-sm text-gray-600">{t("manage.adminTeams")}</p>
            ) : teams.length === 0 ? (
              <p className="text-sm text-gray-500">{t("manage.noTeams")}</p>
            ) : (
              <div className="space-y-2">
                {teams.map((team) => (
                  <label key={team.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.teamIds.includes(team.id)}
                      onChange={() => toggleTeam(team.id)}
                      className="w-4 h-4 accent-primary cursor-pointer"
                    />
                    <span className="text-sm text-gray-700">{team.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <p className="text-sm text-gray-600">
            {t("manage.users.invitationHint", { days: INVITATION_DAYS })}
          </p>

          {error && <FormError>{error}</FormError>}

          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={loading}>
              {t("manage.users.submit")}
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
