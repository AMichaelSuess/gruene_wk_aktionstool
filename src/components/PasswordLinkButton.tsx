"use client";

import { useState } from "react";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { toast } from "@/components/ui/Toaster";
import { readJson, type ErrorBody, type PasswordLinkSent } from "@/lib/api";
import { INVITATION_DAYS, RESET_LINK_HOURS } from "@/lib/login-link-config";

interface PasswordLinkButtonProps {
  userId: string;
  /** Saved address of the account, where the link goes */
  email: string;
  /** Has not chosen a password yet: the link is the invitation, sent again */
  invited: boolean;
  /** Why no link can be sent right now */
  blocked?: string;
}

/** Emails someone a link to choose a password */
export default function PasswordLinkButton({ userId, email, invited, blocked }: PasswordLinkButtonProps) {
  const { apiErrorText } = useErrorText();
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    const res = await fetch(`/api/users/${userId}/password-link`, { method: "POST" }).catch(() => null);
    setSending(false);
    setConfirming(false);
    if (!res?.ok) {
      const data = res ? await readJson<ErrorBody>(res).catch((): ErrorBody => ({})) : {};
      toast.error(apiErrorText(data, "Der Link konnte nicht verschickt werden."));
    } else if ((await readJson<PasswordLinkSent>(res)).sent) {
      toast.success(`E-Mail an ${email} verschickt.`);
    } else {
      toast.error("Der Link konnte nicht verschickt werden.", {
        description: "Bitte prüfe die E-Mail-Adresse und versuche es später noch einmal.",
      });
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">
        {invited
          ? `Die Person hat noch kein eigenes Passwort gewählt. Der Link in der Einladung gilt ${INVITATION_DAYS} Tage.`
          : "Hat die Person ihr Passwort vergessen? Dann schicke ihr einen Link, mit dem sie ein neues wählt."}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!!blocked}
        loading={sending && invited}
        onClick={() => (invited ? send() : setConfirming(true))}
      >
        {invited ? "Einladung erneut schicken" : "Link schicken"}
      </Button>
      {blocked && <p className="text-sm text-gray-600">{blocked}</p>}

      <Dialog open={confirming} onClose={() => setConfirming(false)} title="Hast du mit der Person gesprochen?">
        <div className="mb-6 space-y-3 text-gray-700">
          <p>
            Prüfe zuerst mit einem Anruf, ob die Bitte wirklich von ihr kommt. Eine E-Mail reicht nicht: Vielleicht
            hat jemand anderes Zugriff auf ihr Postfach.
          </p>
          <p>
            Der Link geht an <strong className="wrap-anywhere">{email}</strong> und gilt {RESET_LINK_HOURS} Stunden.
            Bis dahin funktioniert das alte Passwort weiter.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>
            Abbrechen
          </Button>
          <Button type="button" loading={sending} onClick={send}>
            Ja, Link schicken
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
