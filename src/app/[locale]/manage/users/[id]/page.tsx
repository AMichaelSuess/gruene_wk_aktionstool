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
import { ADMIN_TEAMS_NOTICE } from "@/lib/teams";
import PageHeader from "@/components/PageHeader";
import PasswordLinkButton from "@/components/PasswordLinkButton";
import { toast } from "@/components/ui/Toaster";
import { readJson, type AdminUserDetail, type ErrorBody, type Team, type UpdatedUser } from "@/lib/api";
import { useLabels } from "@/components/useLabels";
import { useTranslations } from "next-intl";
import { canHaveTeams, isPlatformAdmin, isStaff } from "@/lib/roles";

const ROLE_OPTIONS = ["EXPERT", "ADMIN", "VOLUNTEER"] as const;

export default function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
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
        toast.success(`${name} ist jetzt ${roleLabel(form)}. Der Link zum Wählen eines Passworts ist unterwegs.`);
      } else if (passwordLink === "failed") {
        toast.warning(`${name} ist jetzt ${roleLabel(form)}, aber der Link für das Passwort konnte nicht verschickt werden.`, {
          description: "Du kannst ihn unter „Bearbeiten“ noch einmal schicken.",
        });
      } else if (passwordLink === "inactive") {
        toast.warning(`${name} ist jetzt ${roleLabel(form)}, hat aber noch kein Passwort.`, {
          description: "Das Konto ist deaktiviert. Aktiviere es und schicke dann unter „Bearbeiten“ die Einladung.",
        });
      }
      router.push("/manage/users");
    } else {
      const data = await readJson<ErrorBody>(res);
      setError(apiErrorText(data, "Fehler beim Speichern"));
    }

    setLoading(false);
  }

  if (fetchLoading) {
    return <div className="text-gray-500">Lade Daten...</div>;
  }

  const promoted = isStaff(form) && !isStaff({ role: savedRole });
  const demoted = !isStaff(form) && isStaff({ role: savedRole });
  const emailEdited = form.email.trim().toLowerCase() !== savedEmail;

  return (
    <div className="max-w-xl">
      <PageHeader title="Benutzer*in bearbeiten" />

      <Card>
        <CardHeader>
          <CardTitle>Daten ändern</CardTitle>
        </CardHeader>

        {platformAdmin && (
          <p className="mb-4 text-sm text-gray-600">
            Diese Person ist Plattform-Admin und darf die Einstellungen des Kreisverbands ändern. Nur ein Plattform-Admin kann ihr Konto
            bearbeiten. Bekommt sie eine andere Rolle, verliert sie dieses Recht.
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Vorname"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              required
              minLength={2}
              maxLength={100}
            />
            <Input
              label="Nachname"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              maxLength={100}
            />
          </div>
          <Input
            label="E-Mail"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
          {emailEdited && (
            <p className="text-sm text-gray-600">
              {isSelf
                ? "Nach dem Speichern wirst du abgemeldet und meldest dich mit der neuen Adresse wieder an."
                : "Nach dem Speichern wird die Person abgemeldet und meldet sich mit der neuen Adresse wieder an."}{" "}
              An die alte Adresse schicken wir einen Hinweis. Prüfe die neue Adresse genau: An sie geht künftig
              der Link zum Anmelden.
              {invited && " Schicke danach die Einladung noch einmal: Der alte Link gilt dann nicht mehr."}
            </p>
          )}
          <Select
            label="Rolle"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as Role })}
            disabled={isSelf}
            options={ROLE_OPTIONS.map((role) => ({ value: role, label: roleLabel({ role, platformAdmin }) }))}
          />
          {promoted && (
            <p className="text-sm text-gray-600">
              Nach dem Speichern wird die Person abgemeldet. Sie bekommt eine E-Mail mit einem Link und wählt damit ein
              Passwort. Ohne Passwort kann sie sich nicht mehr anmelden.
            </p>
          )}
          {demoted && (
            <p className="text-sm text-gray-600">
              Nach dem Speichern wird die Person abgemeldet. Ihr Passwort und ihre Teams werden gelöscht, und sie sieht
              den internen Bereich nicht mehr. Ihr Konto behält sie: Anmelden kann sie sich mit dem Link aus der E-Mail.
            </p>
          )}
          <Select
            label="Status"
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
              Deine eigene Rolle und deinen Status kann nur eine andere Admin-Person ändern.
            </p>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Teams
            </label>
            {form.role === "ADMIN" ? (
              <p className="text-sm text-gray-600">{ADMIN_TEAMS_NOTICE}</p>
            ) : !canHaveTeams(form) ? (
              <p className="text-sm text-gray-600">Freiwillige gehören zu keinem Team.</p>
            ) : allTeams.length === 0 ? (
              <p className="text-sm text-gray-500">Keine Teams vorhanden</p>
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
            <p className="text-sm font-bold case-ui tracking-ui text-ink mb-2">Passwort</p>
            {isSelf ? (
              <p className="text-sm text-gray-600">
                Dein eigenes Passwort änderst du unter{" "}
                <Link href="/manage/account" className="text-primary underline font-bold">Mein Konto</Link>.
              </p>
            ) : !isStaff({ role: savedRole }) ? (
              <p className="text-sm text-gray-600">
                Freiwillige haben kein Passwort. Sie melden sich nur mit dem Link aus der E-Mail an.
              </p>
            ) : demoted ? (
              <p className="text-sm text-gray-600">Das Passwort wird beim Speichern gelöscht.</p>
            ) : (
              <PasswordLinkButton
                userId={id}
                email={savedEmail}
                invited={invited}
                blocked={
                  emailEdited
                    ? "Speichere zuerst die neue E-Mail-Adresse."
                    : !savedActive
                      ? "Das Konto ist deaktiviert. Aktiviere und speichere es zuerst."
                      : undefined
                }
              />
            )}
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
