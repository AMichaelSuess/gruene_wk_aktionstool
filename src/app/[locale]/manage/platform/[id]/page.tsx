"use client";

import { useTranslations } from "next-intl";
import { use, useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import PageHeader from "@/components/PageHeader";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import { readJson, type PlatformChapter } from "@/lib/api";
import { StatusDialog } from "../StatusAction";
import SettingsForm from "./SettingsForm";

/** The settings and addresses of one chapter. A draft can go live from here, every other step is in the list. Its members are managed at its own address */
export default function ChapterPage({ params }: { params: Promise<{ id: string }> }) {
  const t = useTranslations();
  const { id } = use(params);
  const [chapter, setChapter] = useState<PlatformChapter | null>(null);
  const [failed, setFailed] = useState(false);
  const [goingLive, setGoingLive] = useState(false);

  // Again after the settings were saved: then less may be missing
  const load = useCallback(
    () =>
      fetch(`/api/platform/chapters/${id}`)
        .then(async (res) => (res.ok ? setChapter(await readJson<PlatformChapter>(res)) : setFailed(true)))
        .catch(() => setFailed(true)),
    [id]
  );
  useEffect(() => void load(), [load]);

  if (failed) return <FormError>{t("manage.platform.loadFailed")}</FormError>;
  if (!chapter) return <div className="text-gray-500">{t("manage.platform.loadingOne")}</div>;

  async function handleSaved(goLive: boolean) {
    await load();
    setGoingLive(goLive);
  }

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={chapter.fullName}
        description={t(`manage.platform.statusText.${chapter.status}`, { address: chapter.domains.at(0)?.hostname ?? "" })}
        actions={
          <Link href="/manage/platform">
            <Button variant="outline">{t("manage.platform.back")}</Button>
          </Link>
        }
      />
      <SettingsForm chapterId={id} draft={chapter.status === "DRAFT"} current={chapter.current} onSaved={handleSaved} />
      {goingLive && <StatusDialog chapter={chapter} onChange={setChapter} onClose={() => setGoingLive(false)} />}
    </div>
  );
}
