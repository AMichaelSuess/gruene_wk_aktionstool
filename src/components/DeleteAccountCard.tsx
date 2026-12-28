"use client";

import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { useErrorText } from "@/components/useErrorText";
import { useLogOut } from "@/components/useLogOut";
import Button from "@/components/ui/Button";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import Dialog from "@/components/ui/Dialog";
import FormError from "@/components/ui/FormError";
import { readJson, type ErrorBody } from "@/lib/api";

/** "Konto löschen" in "Mein Konto", for volunteers */
export default function DeleteAccountCard() {
  const { apiErrorText } = useErrorText();
  const logOut = useLogOut();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    setError("");
    setDeleting(true);
    const res = await fetch("/api/me", { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      const data = res ? await readJson<ErrorBody>(res).catch((): ErrorBody => ({})) : {};
      setError(apiErrorText(data, "Das Konto konnte nicht gelöscht werden. Bitte versuche es erneut."));
      setDeleting(false);
      return;
    }
    await logOut("/login?accountDeleted=1");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Konto löschen</CardTitle>
      </CardHeader>
      <p className="mb-4 text-sm text-gray-600">
        Du kannst dein Konto jederzeit löschen. Bei Aktionen kannst du auch ohne Konto mitmachen.
      </p>
      <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(true)}>
        Konto löschen
      </Button>

      <Dialog open={confirming} onClose={() => setConfirming(false)} title="Konto wirklich löschen?">
        <div className="mb-6 space-y-3 text-gray-700">
          <p>Wir löschen dein Konto mit allen Angaben darin. Das kann nicht rückgängig gemacht werden.</p>
          <p>
            <strong>Deine Anmeldungen für Aktionen bleiben bestehen.</strong> Möchtest du bei einer Aktion doch nicht
            mitmachen? Dann melde dich vorher unter{" "}
            <Link href="/manage/my-signups" className="text-primary underline">
              Meine Anmeldungen
            </Link>{" "}
            ab.
          </p>
        </div>
        {error && <div className="mb-4"><FormError>{error}</FormError></div>}
        <div className="flex flex-wrap gap-3 justify-end">
          <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>
            Abbrechen
          </Button>
          <Button type="button" variant="danger" loading={deleting} onClick={handleDelete}>
            Endgültig löschen
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
