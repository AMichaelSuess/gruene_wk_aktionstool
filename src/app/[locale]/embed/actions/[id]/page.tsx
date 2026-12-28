"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import SignupForm, {
  AccountOffer,
  AlreadySignedUpNotice,
  FailureText,
  type SignupOutcome,
} from "@/components/SignupForm";
import AddToCalendar from "@/components/AddToCalendar";
import { readJson, type ActionDetail, type PublicActionDetail } from "@/lib/api";

export default function EmbedActionPage() {
  const t = useTranslations();
  const params = useParams();
  const actionId = params.id as string;

  const [actionTitle, setActionTitle] = useState<string>("");
  const [description, setDescription] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<SignupOutcome | null>(null);

  useEffect(() => {
    const sendHeight = () => {
      const h = document.documentElement.scrollHeight;
      window.parent.postMessage({ type: 'grn-actions-resize', height: h }, '*');
    };
    sendHeight();
    const ro = new ResizeObserver(sendHeight);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, []);


  useEffect(() => {
    if (!actionId) return;

    fetch(`/api/actions/${actionId}`)
      .then((res) => (res.ok ? readJson<ActionDetail | PublicActionDetail>(res) : null))
      .then((data) => {
        if (data?.title) setActionTitle(data.title);
        if (data?.description) setDescription(data.description);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [actionId]);

  if (loading) {
    return (
      <div className="p-4 text-center text-sm text-gray-500">
        {t("embed.loading")}
      </div>
    );
  }

  if (!actionTitle) {
    return (
      <div className="p-4 text-center text-red-600 font-bold case-ui text-sm">
        {t("errors.actionNotFound")}
      </div>
    );
  }

  if (result?.success) {
    return (
      <div className="p-6 rounded-card bg-white text-ink border-ui border-line shadow-ui">
        <h2 className="font-headline text-xl font-bold case-ui text-primary mb-2">
          {t("signupForm.success")}
        </h2>
        <p>{t("embed.thanks")}</p>
        <AlreadySignedUpNotice />
        <AccountOffer />
        <AddToCalendar actionId={actionId} className="mt-4" />
      </div>
    );
  }

  if (result) {
    return (
      <div role="alert" className="p-6 rounded-card bg-white text-ink border-ui border-line shadow-ui">
        <h2 className="font-headline text-xl font-bold case-ui text-danger mb-2">
          {t("signupForm.notPossible")}
        </h2>
        <p><FailureText code={result.code} /></p>
      </div>
    );
  }


  return (
    <div className="p-4">
      <h2 className="font-headline text-xl md:text-2xl font-bold case-ui text-primary mb-4">
        {t("signupForm.title")}
        <br />
        <span className="text-ink text-lg font-normal">{actionTitle}</span>
      </h2>

      {description && (
        <p className="-mt-2 mb-4 text-base text-ink whitespace-pre-line break-words">
          {description}
        </p>
      )}

      <SignupForm
        selectedIds={[actionId]}
        onSuccess={(results) =>
          setResult(results[0] ?? { actionId, success: true })
        }
      />
    </div>
  );
}
