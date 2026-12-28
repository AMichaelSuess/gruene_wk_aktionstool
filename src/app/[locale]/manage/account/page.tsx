"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";
import { useSession } from "next-auth/react";
import { useErrorText } from "@/components/useErrorText";
import { useLogOut } from "@/components/useLogOut";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import Input from "@/components/ui/Input";
import DeleteAccountCard from "@/components/DeleteAccountCard";
import LanguageCard from "@/components/LanguageCard";
import PageHeader from "@/components/PageHeader";
import { readJson, type ErrorBody, type Me } from "@/lib/api";
import { useLabels } from "@/components/useLabels";
import { isStaff } from "@/lib/roles";

const emptyDetails = { firstName: "", lastName: "", phone: "", signalName: "" };
const emptyPasswordForm = { currentPassword: "", newPassword: "", repeated: "" };

export default function AccountPage() {
  const logOut = useLogOut();
  const t = useTranslations();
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
      setDetailsError(apiErrorText(data, t("manage.account.detailsFailed")));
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

    if (form.newPassword !== form.repeated) {
      setError(t("manage.account.mismatch"));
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
      setError(apiErrorText(data, t("manage.account.passwordFailed")));
      return;
    }

    // The password change ends all sessions, this one too: log in again
    setForm(emptyPasswordForm);
    setSuccess(true);
    await logOut("/login?passwordChanged=1");
  }

  if (loading) {
    return <div className="text-gray-500">{t("manage.account.loading")}</div>;
  }

  return (
    <div className="max-w-lg lg:max-w-5xl space-y-6">
      <PageHeader title={t("manage.myAccount")} />

      {mustChangePassword && (
        <div role="status" className="rounded-card border-ui border-primary bg-white text-ink p-4 space-y-1">
          <p className="font-bold">{t("manage.account.choosePassword")}</p>
          <p className="text-sm">
            {t("manage.account.choosePasswordHint")}
          </p>
        </div>
      )}

      {/* Wide screens: the details on the left, everything else on the right */}
      <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-6">
        {!mustChangePassword && <Card>
          <CardHeader>
            <CardTitle>{t("manage.account.details")}</CardTitle>
          </CardHeader>
          <form onSubmit={handleDetailsSubmit} className="space-y-4">
            <p className="text-sm text-gray-600">
              {t("manage.account.detailsHint")}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 items-end gap-4">
              <Input
                label={t("fields.firstName")}
                autoComplete="given-name"
                value={details.firstName}
                onChange={(e) => updateDetails("firstName", e.target.value)}
                required
                minLength={2}
                maxLength={100}
              />
              <Input
                label={t("fields.lastName")}
                autoComplete="family-name"
                value={details.lastName}
                onChange={(e) => updateDetails("lastName", e.target.value)}
                maxLength={100}
              />
              <Input
                label={t("fields.phone")}
                hint={t("shared.contact.optional")}
                type="tel"
                autoComplete="tel"
                value={details.phone}
                onChange={(e) => updateDetails("phone", e.target.value)}
              />
              <Input
                label={t("fields.signalName")}
                hint={t("shared.contact.optional")}
                value={details.signalName}
                onChange={(e) => updateDetails("signalName", e.target.value)}
                placeholder={t("shared.contact.signalPlaceholder")}
              />
            </div>
            <p className="text-sm text-gray-600">
              {t.rich("manage.account.email", { email, strong: (text) => <strong>{text}</strong> })}
              <br />
              {t.rich("manage.account.role", { role: roleInfo ? roleLabel(roleInfo) : "", strong: (text) => <strong>{text}</strong> })}
              <br />
              {t("manage.account.onlyAdmin")}
            </p>

            {detailsError && <FormError>{detailsError}</FormError>}
            {detailsSuccess && <p className="text-sm font-bold text-success">{t("manage.mySignups.edited")}</p>}

            <Button type="submit" disabled={detailsSaving}>
              {detailsSaving ? t("manage.saving") : t("manage.account.saveDetails")}
            </Button>
          </form>
        </Card>}

        <div className="space-y-6">
          {staff && <Card>
            <CardHeader>
              <CardTitle>{t("manage.account.changePassword")}</CardTitle>
            </CardHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label={t("fields.currentPassword")}
                hint={mustChangePassword ? t("manage.account.temporaryPassword") : undefined}
                type="password"
                autoComplete="current-password"
                value={form.currentPassword}
                onChange={(e) => updateForm("currentPassword", e.target.value)}
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 items-end gap-4">
                <Input
                  label={t("shared.newPassword")}
                  hint={t("shared.newPasswordHint")}
                  type="password"
                  autoComplete="new-password"
                  value={form.newPassword}
                  onChange={(e) => updateForm("newPassword", e.target.value)}
                  required
                  minLength={12}
                />
                <Input
                  label={t("shared.repeatPassword")}
                  type="password"
                  autoComplete="new-password"
                  value={form.repeated}
                  onChange={(e) => updateForm("repeated", e.target.value)}
                  required
                />
              </div>

              {error && <FormError>{error}</FormError>}
              {success && (
                <p className="text-sm font-bold text-success">
                  {t("manage.account.passwordChanged")}
                </p>
              )}

              <Button type="submit" disabled={saving}>
                {saving ? t("manage.saving") : t("manage.account.changePassword")}
              </Button>
            </form>
          </Card>}

          <LanguageCard />

          {!staff && <DeleteAccountCard />}
        </div>
      </div>
    </div>
  );
}
