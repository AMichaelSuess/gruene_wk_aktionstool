"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useSession } from "next-auth/react";
import { useErrorText } from "@/components/useErrorText";
import { useLogOut } from "@/components/useLogOut";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import Input from "@/components/ui/Input";
import DeleteAccountCard from "@/components/DeleteAccountCard";
import PageHeader from "@/components/PageHeader";
import { readJson, type ErrorBody, type Me } from "@/lib/api";
import { useLabels } from "@/components/useLabels";
import { isStaff } from "@/lib/roles";

const emptyDetails = { firstName: "", lastName: "", phone: "", signalName: "" };
const emptyPasswordForm = { currentPassword: "", newPassword: "", wiederholung: "" };

export default function AccountPage() {
  const logOut = useLogOut();
  const { apiErrorText } = useErrorText();
  const { roleLabel } = useLabels();
  const { update } = useSession();

  // Name and contact details
  const [details, setDetails] = useState(emptyDetails);
  const [email, setEmail] = useState("");
  // An admin set the password: no other page opens until it is changed (src/lib/roles.ts)
  const [mustChangePassword, setMustChangePassword] = useState(false);
  // Experts and admins have a password; volunteers have none, but can delete their account
  const [staff, setStaff] = useState(false);
  const [roleInfo, setRoleInfo] = useState<Pick<Me, "role" | "platformAdmin"> | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailsError, setDetailsError] = useState("");
  const [detailsSuccess, setDetailsSuccess] = useState(false);
  const [detailsSaving, setDetailsSaving] = useState(false);

  // Password
  const [form, setForm] = useState(emptyPasswordForm);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => readJson<Me>(r))
      .then((data) => {
        setDetails({
          firstName: data.firstName ?? "",
          lastName: data.lastName ?? "",
          phone: data.phone ?? "",
          signalName: data.signalName ?? "",
        });
        setEmail(data.email ?? "");
        setStaff(isStaff(data));
        setRoleInfo(data);
        setMustChangePassword(data.mustChangePassword === true);
        setLoading(false);
      });
  }, []);

  function updateDetails(field: keyof typeof emptyDetails, value: string) {
    setDetails((prev) => ({ ...prev, [field]: value }));
    setDetailsSuccess(false);
  }

  async function handleDetailsSubmit(e: FormEvent) {
    e.preventDefault();
    setDetailsError("");
    setDetailsSuccess(false);
    setDetailsSaving(true);

    const res = await fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(details),
    });
    setDetailsSaving(false);

    if (!res.ok) {
      const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
      setDetailsError(apiErrorText(data, "Die Angaben konnten nicht gespeichert werden."));
      return;
    }

    // Reload the session so the new name shows in the sidebar right away. Only an
    // argument turns this into a POST with trigger "update"; the jwt callback then reads
    // the name from the database, the content of the argument is ignored.
    await update({});
    setDetailsSuccess(true);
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
    await logOut("/login?passwordChanged=1");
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
            Dein jetziges Passwort ist nur vorläufig. Danach kannst du alle Seiten nutzen.
          </p>
        </div>
      )}

      {!mustChangePassword && <Card>
        <CardHeader>
          <CardTitle>Meine Angaben</CardTitle>
        </CardHeader>
        <form onSubmit={handleDetailsSubmit} className="space-y-4">
          <p className="text-sm text-gray-600">
            Damit füllen wir das Formular aus, wenn du dich für eine Aktion anmeldest. Telefonnummer und
            Signal-Nutzername sind hier freiwillig.
          </p>
          <Input
            label="Vorname"
            autoComplete="given-name"
            value={details.firstName}
            onChange={(e) => updateDetails("firstName", e.target.value)}
            required
            minLength={2}
            maxLength={100}
          />
          <Input
            label="Nachname"
            autoComplete="family-name"
            value={details.lastName}
            onChange={(e) => updateDetails("lastName", e.target.value)}
            maxLength={100}
          />
          <Input
            label="Telefonnummer"
            hint="freiwillig"
            type="tel"
            autoComplete="tel"
            value={details.phone}
            onChange={(e) => updateDetails("phone", e.target.value)}
          />
          <Input
            label="Signal-Nutzername"
            hint="freiwillig"
            value={details.signalName}
            onChange={(e) => updateDetails("signalName", e.target.value)}
            placeholder="z.B. name.123"
          />
          <p className="text-sm text-gray-600">
            E-Mail-Adresse (Login): <strong>{email}</strong>
            <br />
            Rolle: <strong>{roleInfo && roleLabel(roleInfo)}</strong>
            <br />
            E-Mail-Adresse und Rolle kann nur ein Admin ändern.
          </p>

          {detailsError && <FormError>{detailsError}</FormError>}
          {detailsSuccess && <p className="text-sm font-bold text-success">Deine Angaben wurden gespeichert.</p>}

          <Button type="submit" disabled={detailsSaving}>
            {detailsSaving ? "Wird gespeichert..." : "Angaben speichern"}
          </Button>
        </form>
      </Card>}

      {staff && <Card>
        <CardHeader>
          <CardTitle>Passwort ändern</CardTitle>
        </CardHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Aktuelles Passwort"
            hint={mustChangePassword ? "das vorläufige Passwort" : undefined}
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

          {error && <FormError>{error}</FormError>}
          {success && (
            <p className="text-sm font-bold text-success">
              Dein Passwort wurde geändert. Du wirst jetzt abgemeldet und kannst dich mit dem neuen Passwort wieder anmelden.
            </p>
          )}

          <Button type="submit" disabled={saving}>
            {saving ? "Wird gespeichert..." : "Passwort ändern"}
          </Button>
        </form>
      </Card>}

      {!staff && <DeleteAccountCard />}
    </div>
  );
}
