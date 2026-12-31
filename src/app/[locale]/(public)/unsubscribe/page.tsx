"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { formatDate } from "@/lib/dates";
import { readJson, type SignupLookup } from "@/lib/api";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import ButtonLink from "@/components/ui/ButtonLink";
import TextLink from "@/components/ui/TextLink";

type Status = "loading" | "ready" | "sending" | "done" | "invalid" | "error";

// Confirmation step for the unsubscribe link in emails. Unsubscribing only
// happens when a person clicks the button, never just by opening the link
// (mail scanners open every link in a mail).
function ConfirmContent() {
  const locale = useLocale();
  const t = useTranslations("public");
  const common = useTranslations("common");
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [status, setStatus] = useState<Status>(token ? "loading" : "invalid");
  const [action, setAction] = useState<SignupLookup | null>(null);

  useEffect(() => {
    if (!token) return;
    fetch("/api/signups/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        if (!res.ok) {
          setStatus(res.status === 404 || res.status === 400 ? "invalid" : "error");
          return;
        }
        setAction(await readJson<SignupLookup>(res));
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [token]);

  async function handleUnsubscribe() {
    setStatus("sending");
    try {
      const res = await fetch("/api/signups/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (res.ok) setStatus("done");
      else if (res.status === 404 || res.status === 400) setStatus("invalid");
      else setStatus("error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-12 text-center">
      <Card size="lg" elevation="brand">
        {status === "loading" ? (
          <p className="text-ink">{common("loading")}</p>
        ) : status === "invalid" ? (
          <>
            <p className="font-headline font-bold text-danger text-2xl case-ui mb-2">
              {t("unsubscribe.notPossible")}
            </p>
            <p className="text-ink mt-2">
              {t("unsubscribe.invalid")}
            </p>
          </>
        ) : status === "error" ? (
          <>
            <p className="font-headline font-bold text-danger text-2xl case-ui mb-2">
              {t("unsubscribe.error")}
            </p>
            <p className="text-ink mt-2">
              {t("unsubscribe.errorText")}
            </p>
          </>
        ) : status === "done" ? (
          <>
            <p className="font-headline font-bold text-primary text-2xl case-ui mb-2">
              {t("unsubscribe.done")}
            </p>
            <p className="text-ink mt-2">
              {t("unsubscribe.doneText")}
            </p>
          </>
        ) : (
          <>
            <p className="font-headline font-bold text-primary text-2xl case-ui mb-2">
              {t("unsubscribe.question")}
            </p>
            {action && (
              <p className="text-ink mt-2">
                <strong>{action.title}</strong>
                <br />
                {formatDate(locale, action.date, "weekdayAndDate")}, {common("time", { time: action.startTime })}
              </p>
            )}
            <p className="text-ink mt-4 mb-6">
              {t("unsubscribe.pressButton")}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button size="lg" onClick={handleUnsubscribe} disabled={status === "sending"}>{t(status === "sending" ? "unsubscribe.sending" : "unsubscribe.submit")}</Button>
              <ButtonLink href="/" variant="secondary" size="lg">{common("cancel")}</ButtonLink>
            </div>
          </>
        )}
        {(status === "done" || status === "invalid" || status === "error") && (
          <TextLink href="/" strong className="mt-6 inline-block">
            {t("signup.back")}
          </TextLink>
        )}
      </Card>
    </div>
  );
}

export default function UnsubscribeConfirmPage() {
  const common = useTranslations("common");
  return (
    <Suspense fallback={<div className="max-w-2xl mx-auto px-4 py-12 text-center">{common("loading")}</div>}>
      <ConfirmContent />
    </Suspense>
  );
}
