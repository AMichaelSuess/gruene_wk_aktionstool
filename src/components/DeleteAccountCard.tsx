"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { useErrorText } from "@/components/useErrorText";
import { useLogOut } from "@/components/useLogOut";
import Button from "@/components/ui/Button";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import { useMyChapters } from "@/components/useMyChapters";
import Dialog from "@/components/ui/Dialog";
import FormError from "@/components/ui/FormError";
import { readJson, type ErrorBody } from "@/lib/api";

/** "Konto löschen" in "Mein Konto", for volunteers */
export default function DeleteAccountCard() {
  const t = useTranslations("manage");
  const common = useTranslations("common");
  const { apiErrorText } = useErrorText();
  const logOut = useLogOut();
  const chapters = useMyChapters();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    setError("");
    setDeleting(true);
    const res = await fetch("/api/me", { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      const data = res ? await readJson<ErrorBody>(res).catch((): ErrorBody => ({})) : {};
      setError(apiErrorText(data, t("deleteAccount.failed")));
      setDeleting(false);
      return;
    }
    await logOut("/login?accountDeleted=1");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("deleteAccount.title")}</CardTitle>
      </CardHeader>
      <p className="mb-4 text-sm text-gray-600">
        {t("deleteAccount.text")}
      </p>
      <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(true)}>
        {t("deleteAccount.title")}
      </Button>

      <Dialog open={confirming} onClose={() => setConfirming(false)} title={t("deleteAccount.question")}>
        <div className="mb-6 space-y-3 text-gray-700">
          <p>{t("deleteAccount.permanent")}</p>
          {chapters.length > 1 && (
            <p>
              <strong>{t("deleteAccount.everywhere", { chapters: chapters.map(({ name }) => name).join(", ") })}</strong>
            </p>
          )}
          <p>
            {t.rich("deleteAccount.signupsStay", {
              strong: (text) => <strong>{text}</strong>,
              link: (text) => (
                <Link href="/manage/my-signups" className="text-primary underline">
                  {text}
                </Link>
              ),
            })}
          </p>
        </div>
        {error && <div className="mb-4"><FormError>{error}</FormError></div>}
        <div className="flex flex-wrap gap-3 justify-end">
          <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>
            {common("cancel")}
          </Button>
          <Button type="button" variant="danger" loading={deleting} onClick={handleDelete}>
            {t("deletePermanently")}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
