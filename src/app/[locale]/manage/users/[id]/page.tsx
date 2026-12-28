"use client";

import { useEffect, useState, use } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { useSession } from "next-auth/react";
import type { Role } from "@prisma/client";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";

import PageHeader from "@/components/PageHeader";
import PasswordLinkButton from "@/components/PasswordLinkButton";
import { toast } from "@/components/ui/Toaster";
import { readJson, type AdminUserDetail, type ErrorBody, type Team, type UpdatedUser } from "@/lib/api";
import { useLabels } from "@/components/useLabels";
import { useTranslations } from "next-intl";
import { canHaveTeams, isPlatformAdmin, isStaff } from "@/lib/roles";

const ROLE_OPTIONS = ["EXPERT", "ADMIN", "VOLUNTEER"] as const;

export default function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  const { roleLabel } = useLabels();
  const accountStatus = useTranslations("enums.accountStatus");
  const { id } = use(params);
  const router = useRouter();
  const { data: session } = useSession();
  // The API also locks your own role and status (self-lockout)
  const isSelf = session?.user.id === id;
  const [allTeams, setAllTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [error, setError] = useState("");
  const [savedEmail, setSavedEmail] = useState("");
  const [savedActive, setSavedActive] = useState(true);
  const [savedRole, setSavedRole] = useState<Role>("EXPERT");
  // Has not chosen a password yet
  const [invited, setInvited] = useState(false);
  const [platformAdmin, setPlatformAdmin] = useState(false);

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    role: "EXPERT" as Role,
    active: true,
    teamIds: [] as string[],
  });

  useEffect(() => {
    Promise.all([
      fetch(`/api/users/${id}`).then((r) => (r.ok ? readJson<AdminUserDetail>(r) : null)),
      fetch("/api/teams").then((r) => readJson<Team[]>(r)),
    ]).then(([user, teams]) => {
      if (user) {
        setSavedEmail(user.email);
        setSavedActive(user.active);
        setSavedRole(user.role);
        setInvited(user.mustChangePassword);
        setPlatformAdmin(isPlatformAdmin(user));
        setForm({
          firstName: user.firstName,
          lastName: user.lastName ?? "",
          email: user.email,
          role: user.role,
          active: user.active,
          teamIds: user.teams.map((t) => t.id),
        });
      }
      setAllTeams(teams);
      setFetchLoading(false);
    });
  }, [id]);

  function toggleTeam(teamId: string) {
    setForm((f) => ({
      ...f,
      teamIds: f.teamIds.includes(teamId)
        ? f.teamIds.filter((tid) => tid !== teamId)
        : [...f.teamIds, teamId],
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const payload: Record<string, unknown> = {
      firstName: form.firstName,
      lastName: form.lastName,
      email: form.email,
      role: form.role,
      active: form.active,
      // Admins stand above the teams and get no team assignment
      teamIds: canHaveTeams(form) ? form.teamIds : [],
    };

    const res = await fetch(`/api/users/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const { name, passwordLink } = await readJson<UpdatedUser>(res);
      if (passwordLink === "sent") {
        toast.success(t("manage.users.roleChanged.sent", { name, role: form.role }));
      } else if (passwordLink === "failed") {
        toast.warning(t("manage.users.roleChanged.failed", { name, role: form.role }), {
          description: t("manage.users.roleChanged.failedHint"),
        });
      } else if (passwordLink === "inactive") {
        toast.warning(t("manage.users.roleChanged.inactive", { name, role: form.role }), {
          description: t("manage.users.roleChanged.inactiveHint"),
        });
      }
      router.push("/manage/users");
    } else {
      const data = await readJson<ErrorBody>(res);
      setError(apiErrorText(data, t("manage.saveFailed")));
    }

    setLoading(false);
  }

  if (fetchLoading) {
    return <div className="text-gray-500">{t("manage.users.loadingOne")}</div>;
  }

  const promoted = isStaff(form) && !isStaff({ role: savedRole });
  const demoted = !isStaff(form) && isStaff({ role: savedRole });
  const emailEdited = form.email.trim().toLowerCase() !== savedEmail;

  return (
    <div className="max-w-xl">
      <PageHeader title={t("manage.users.edit")} />

      <Card>
        <CardHeader>
          <CardTitle>{t("manage.users.details")}</CardTitle>
        </CardHeader>

        {platformAdmin && (
          <p className="mb-4 text-sm text-gray-600">
            {t("manage.users.platformAdmin")}
          </p>
        )}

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
          {emailEdited && (
            <p className="text-sm text-gray-600">
              {isSelf
                ? t("manage.users.emailSelf")
                : t("manage.users.emailOther")}{" "}
              {t("manage.users.emailNotice")}
              {invited && ` ${t("manage.users.emailInvited")}`}
            </p>
          )}
          <Select
            label={t("fields.role")}
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as Role })}
            disabled={isSelf}
            options={ROLE_OPTIONS.map((role) => ({ value: role, label: roleLabel({ role, platformAdmin }) }))}
          />
          {promoted && (
            <p className="text-sm text-gray-600">
              {t("manage.users.promoted")}
            </p>
          )}
          {demoted && (
            <p className="text-sm text-gray-600">
              {t("manage.users.demoted")}
            </p>
          )}
          <Select
            label={t("manage.status")}
            value={form.active ? "active" : "inactive"}
            onChange={(e) => setForm({ ...form, active: e.target.value === "active" })}
            disabled={isSelf}
            options={[
              { value: "active", label: accountStatus("active") },
              { value: "inactive", label: accountStatus("inactive") },
            ]}
          />
          {isSelf && (
            <p className="text-sm text-gray-600">
              {t("manage.users.ownRole")}
            </p>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              {t("fields.teams")}
            </label>
            {form.role === "ADMIN" ? (
              <p className="text-sm text-gray-600">{t("manage.adminTeams")}</p>
            ) : !canHaveTeams(form) ? (
              <p className="text-sm text-gray-600">{t("manage.users.volunteersNoTeams")}</p>
            ) : allTeams.length === 0 ? (
              <p className="text-sm text-gray-500">{t("manage.noTeams")}</p>
            ) : (
              <div className="space-y-2">
                {allTeams.map((team) => (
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

          <div>
            <p className="text-sm font-bold case-ui tracking-ui text-ink mb-2">{t("fields.password")}</p>
            {isSelf ? (
              <p className="text-sm text-gray-600">
                {t.rich("manage.users.ownPassword", {
                  link: (text) => (
                    <Link href="/manage/account" className="text-primary underline font-bold">
                      {text}
                    </Link>
                  ),
                })}
              </p>
            ) : !isStaff({ role: savedRole }) ? (
              <p className="text-sm text-gray-600">
                {t("manage.users.volunteersNoPassword")}
              </p>
            ) : demoted ? (
              <p className="text-sm text-gray-600">{t("manage.users.passwordWillBeDeleted")}</p>
            ) : (
              <PasswordLinkButton
                userId={id}
                email={savedEmail}
                invited={invited}
                blocked={
                  emailEdited
                    ? t("manage.users.saveEmailFirst")
                    : !savedActive
                      ? t("manage.users.activateFirst")
                      : undefined
                }
              />
            )}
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
