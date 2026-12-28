"use client";

import { useTranslations } from "next-intl";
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
  const t = useTranslations("manage.passwordLink");
  const common = useTranslations("common");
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
      toast.error(apiErrorText(data, t("failed")));
    } else if ((await readJson<PasswordLinkSent>(res)).sent) {
      toast.success(t("sent", { email }));
    } else {
      toast.error(t("failed"), {
        description: t("failedHint"),
      });
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">
        {invited
          ? t("invited", { days: INVITATION_DAYS })
          : t("forgotten")}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!!blocked}
        loading={sending && invited}
        onClick={() => (invited ? send() : setConfirming(true))}
      >
        {invited ? t("inviteAgain") : t("send")}
      </Button>
      {blocked && <p className="text-sm text-gray-600">{blocked}</p>}

      <Dialog open={confirming} onClose={() => setConfirming(false)} title={t("question")}>
        <div className="mb-6 space-y-3 text-gray-700">
          <p>
            {t("check")}
          </p>
          <p>
            {t.rich("validity", {
              email,
              hours: RESET_LINK_HOURS,
              strong: (text) => <strong className="wrap-anywhere">{text}</strong>,
            })}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>
            {common("cancel")}
          </Button>
          <Button type="button" loading={sending} onClick={send}>
            {t("confirm")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
