"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import FormError from "@/components/ui/FormError";
import { readJson, type ErrorBody, type MySignup } from "@/lib/api";

interface UnsubscribeDialogProps {
  signup: MySignup;
  onClose: () => void;
  onDone: (message: string) => void;
}

export default function UnsubscribeDialog({ signup, onClose, onDone }: UnsubscribeDialogProps) {
  const t = useTranslations("manage.mySignups");
  const common = useTranslations("common");
  const { apiErrorText } = useErrorText();
  const { action } = signup;
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  async function handleUnsubscribe() {
    setError("");
    setSending(true);
    const res = await fetch(`/api/me/signups/${signup.id}`, { method: "DELETE" }).catch(() => null);
    // 404: already unsubscribed, e.g. with the link in the email
    if (!res || (!res.ok && res.status !== 404)) {
      const data = res ? await readJson<ErrorBody>(res).catch((): ErrorBody => ({})) : {};
      setError(apiErrorText(data, t("unsubscribeFailed")));
      setSending(false);
      return;
    }
    onDone(t("unsubscribed"));
  }

  return (
    <Dialog open onClose={onClose} title={t("unsubscribeQuestion")}>
      <div className="mb-6 space-y-3 text-ink">
        <p>
          <strong className="break-words">{action.title}</strong>
          <br />
          {format(new Date(action.date), "EEEE, d. MMMM yyyy", { locale: de })}, {common("time", { time: action.startTime })}
        </p>
        <p>{t("unsubscribeText")}</p>
      </div>
      {error && <div className="mb-4"><FormError>{error}</FormError></div>}
      <div className="flex flex-wrap gap-3 justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>
          {common("cancel")}
        </Button>
        <Button type="button" variant="danger" loading={sending} onClick={handleUnsubscribe}>
          {t("unsubscribeSubmit")}
        </Button>
      </div>
    </Dialog>
  );
}
