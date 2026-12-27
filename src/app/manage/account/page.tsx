"use client";

import { useEffect, useState, type FormEvent } from "react";
import { signOut, useSession } from "next-auth/react";
import Button from "@/components/ui/Button";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import Input from "@/components/ui/Input";
import PageHeader from "@/components/PageHeader";
import { readJson, type ErrorBody, type Me } from "@/lib/api";
import { apiErrorText } from "@/lib/error-text";

const emptyPasswordForm = { currentPassword: "", newPassword: "", wiederholung: "" };

export default function AccountPage() {
  const { update } = useSession();

  // Name
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // An admin set the password: no other page opens until it is changed (src/lib/roles.ts)
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [nameError, setNameError] = useState("");
  const [nameSuccess, setNameSuccess] = useState(false);
  const [nameSaving, setNameSaving] = useState(false);

  // Password
  const [form, setForm] = useState(emptyPasswordForm);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => readJson<Me>(r))
      .then((data) => {
        setName(data.name ?? "");
        setEmail(data.email ?? "");
        setMustChangePassword(data.mustChangePassword === true);
        setLoading(false);
      });
  }, []);

  async function handleNameSubmit(e: FormEvent) {
    e.preventDefault();
    setNameError("");
    setNameSuccess(false);
    setNameSaving(true);

    const res = await fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    setNameSaving(false);

    if (!res.ok) {
      const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
      setNameError(apiErrorText(data, "Der Name konnte nicht gespeichert werden."));
      return;
    }

    // Reload the session so the new name shows in the sidebar right away. Only an
    // argument turns this into a POST with trigger "update"; the jwt callback then reads
    // the name from the database, the content of the argument is ignored.
    await update({});
    setNameSuccess(true);
  }

  function updateForm(field: keyof typeof emptyPasswordForm, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setSuccess(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess(false);

    if (form.newPassword !== form.wiederholung) {
      setError("Die beiden neuen Passwörter stimmen nicht überein.");
      return;
    }

    setSaving(true);
    const res = await fetch("/api/me/password", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      }),
    });
    setSaving(false);

    if (!res.ok) {
      const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
      setError(apiErrorText(data, "Das Passwort konnte nicht geändert werden."));
      return;
    }

    // The password change ends all sessions, this one too: log in again
    setForm(emptyPasswordForm);
    setSuccess(true);
    await signOut({ callbackUrl: "/login?passwordChanged=1" });
  }

  if (loading) {
    return <div className="text-gray-500">Lade Konto...</div>;
  }

  return (
    <div className="max-w-lg space-y-6">
      <PageHeader title="Mein Konto" />

      {mustChangePassword && (
        <div role="status" className="rounded-card border-ui border-primary bg-white text-ink p-4 space-y-1">
          <p className="font-bold">Bitte wähle zuerst ein eigenes Passwort.</p>
          <p className="text-sm">
            Dein jetziges Passwort hast du von einem Admin bekommen. Danach kannst du alle Seiten nutzen.
          </p>
        </div>
      )}

      {!mustChangePassword && <Card>
        <CardHeader>
          <CardTitle>Name</CardTitle>
        </CardHeader>
        <form onSubmit={handleNameSubmit} className="space-y-4">
          <Input
            label="Name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameSuccess(false);
            }}
            required
            minLength={2}
            maxLength={100}
          />
          <p className="text-sm text-gray-600">
            E-Mail-Adresse (Login): <strong>{email}</strong>
            <br />
            Die E-Mail-Adresse kann nur ein Admin ändern.
          </p>

          {nameError && <p className="text-sm font-bold text-danger">{nameError}</p>}
          {nameSuccess && <p className="text-sm font-bold text-success">Dein Name wurde gespeichert.</p>}

          <Button type="submit" disabled={nameSaving}>
            {nameSaving ? "Wird gespeichert..." : "Name speichern"}
          </Button>
        </form>
      </Card>}

      <Card>
        <CardHeader>
          <CardTitle>Passwort ändern</CardTitle>
        </CardHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Aktuelles Passwort"
            hint={mustChangePassword ? "das Passwort vom Admin" : undefined}
            type="password"
            autoComplete="current-password"
            value={form.currentPassword}
            onChange={(e) => updateForm("currentPassword", e.target.value)}
            required
          />
          <Input
            label="Neues Passwort"
            hint="mindestens 12 Zeichen"
            type="password"
            autoComplete="new-password"
            value={form.newPassword}
            onChange={(e) => updateForm("newPassword", e.target.value)}
            required
            minLength={12}
          />
          <Input
            label="Neues Passwort wiederholen"
            type="password"
            autoComplete="new-password"
            value={form.wiederholung}
            onChange={(e) => updateForm("wiederholung", e.target.value)}
            required
          />

          {error && <p className="text-sm font-bold text-danger">{error}</p>}
          {success && (
            <p className="text-sm font-bold text-success">
              Dein Passwort wurde geändert. Du wirst jetzt abgemeldet und kannst dich mit dem neuen Passwort wieder anmelden.
            </p>
          )}

          <Button type="submit" disabled={saving}>
            {saving ? "Wird gespeichert..." : "Passwort ändern"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
