"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useErrorText } from "@/components/useErrorText";
import { readJson, type ErrorBody } from "@/lib/api";

/** Sends a change and keeps the state of the form: `send` returns the answer, or null after an error */
export function useSend() {
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send<T>(url: string, method: string, body?: unknown, labels?: Record<string, string>): Promise<T | null> {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(url, {
        method,
        ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
      if (res.ok) return await readJson<T>(res);
      setError(apiErrorText(await readJson<ErrorBody>(res), t("manage.platform.actionFailed"), { labels }));
    } catch {
      setError(t("manage.platform.actionFailed"));
    } finally {
      setBusy(false);
    }
    return null;
  }

  return { send, busy, error };
}
