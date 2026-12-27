"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import { ADMIN_TEAMS_NOTICE } from "@/lib/teams";
import PageHeader from "@/components/PageHeader";
import PasswordLinkButton from "@/components/PasswordLinkButton";
import { readJson, type AdminUser, type ErrorBody, type Team } from "@/lib/api";
import { apiErrorText } from "@/lib/error-text";

export default function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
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
  // Has not chosen a password yet
  const [invited, setInvited] = useState(false);

  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "EXPERT",
    active: true,
    teamIds: [] as string[],
  });

  useEffect(() => {
    Promise.all([
      fetch("/api/users").then((r) => readJson<AdminUser[]>(r)),
      fetch("/api/teams").then((r) => readJson<Team[]>(r)),
    ]).then(([users, teams]) => {
      const user = users.find((u) => u.id === id);
      if (user) {
        setSavedEmail(user.email);
        setSavedActive(user.active);
        setInvited(user.mustChangePassword);
        setForm({
          name: user.name,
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
      name: form.name,
      email: form.email,
      role: form.role,
      active: form.active,
      // Admins stand above the teams and get no team assignment
      teamIds: form.role === "ADMIN" ? [] : form.teamIds,
    };

    const res = await fetch(`/api/users/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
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

  const emailEdited = form.email.trim().toLowerCase() !== savedEmail;

  return (
    <div className="max-w-xl">
      <PageHeader title="Benutzer*in bearbeiten" />

      <Card>
        <CardHeader>
          <CardTitle>Daten ändern</CardTitle>
        </CardHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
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
            onChange={(e) => setForm({ ...form, role: e.target.value })}
            disabled={isSelf}
            options={[
              { value: "EXPERT", label: "Expert*in" },
              { value: "ADMIN", label: "Admin" },
            ]}
          />
          <Select
            label="Status"
            value={form.active ? "active" : "inactive"}
            onChange={(e) => setForm({ ...form, active: e.target.value === "active" })}
            disabled={isSelf}
            options={[
              { value: "active", label: "Aktiv" },
              { value: "inactive", label: "Inaktiv" },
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
