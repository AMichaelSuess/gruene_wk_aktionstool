"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import FormError from "@/components/ui/FormError";
import { toast } from "@/components/ui/Toaster";
import { CHAPTERS_CHANGED } from "@/components/useMyChapters";
import type { PlatformChapter } from "@/lib/api";
import { MissingList } from "./MissingList";
import { useSend } from "./useSend";

const STEPS = {
  DRAFT: { step: "goLive", next: "LIVE", variant: "primary" },
  LIVE: { step: "archive", next: "ARCHIVED", variant: "danger" },
  ARCHIVED: { step: "reopen", next: "LIVE", variant: "primary" },
} as const;

interface StatusActionProps {
  chapter: PlatformChapter;
  onChange: (chapter: PlatformChapter) => void;
}

/** Asks before the next step of a chapter: go live, archive or open again. If that isn't possible yet, it says why. Shown while mounted */
export function StatusDialog({ chapter, onChange, onClose }: StatusActionProps & { onClose: () => void }) {
  const t = useTranslations();
  const { send, busy, error } = useSend();
  const { step, next, variant } = STEPS[chapter.status];
  const name = chapter.shortName;
  const label = t(`manage.platform.${step}`);
  const obstacle =
    step !== "archive" ? (chapter.ready ? null : <MissingList chapter={chapter} />)
    : chapter.current ? t("manage.platform.archiveCurrent")
    : chapter.upcomingActions > 0 ? t("manage.platform.archiveUpcoming", { count: chapter.upcomingActions })
    : null;

  async function confirm() {
    const changed = await send<PlatformChapter>(`/api/platform/chapters/${chapter.id}/status`, "PUT", { status: next });
    if (!changed) return;
    onClose();
    onChange(changed);
    window.dispatchEvent(new Event(CHAPTERS_CHANGED));
    toast.success(t(next === "LIVE" ? "manage.platform.wentLive" : "manage.platform.archived", { name }));
  }

  return (
    <Dialog open onClose={onClose} title={label}>
      <div className="mb-6 text-gray-700 space-y-3">
        {obstacle ?? <p>{t(`manage.platform.${step}Text`, { name })}</p>}
        {error && <FormError>{error}</FormError>}
      </div>
      <div className="flex flex-wrap gap-3 justify-end">
        <Button variant="secondary" onClick={onClose}>{t(obstacle ? "common.close" : "common.cancel")}</Button>
        {!obstacle && <Button variant={variant} loading={busy} onClick={confirm}>{label}</Button>}
      </div>
    </Dialog>
  );
}

/** The button for the next step, in the list */
export default function StatusAction(props: StatusActionProps) {
  const t = useTranslations();
  const [asking, setAsking] = useState(false);
  const { step, variant } = STEPS[props.chapter.status];
  const label = t(`manage.platform.${step}`);
  return (
    <>
      <Button variant={variant} size="sm" onClick={() => setAsking(true)} aria-label={`${label}: ${props.chapter.fullName}`}>{label}</Button>
      {asking && <StatusDialog {...props} onClose={() => setAsking(false)} />}
    </>
  );
}
