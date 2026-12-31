"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import PageHeader from "@/components/PageHeader";
import FormError from "@/components/ui/FormError";
import { readJson, type PlatformChapter } from "@/lib/api";
import StatusAction from "./StatusAction";
import StatusBadge from "./StatusBadge";
import LoadingText from "@/components/ui/LoadingText";
import ButtonLink from "@/components/ui/ButtonLink";
import Card from "@/components/ui/Card";

/** All chapters, for platform admins only */
export default function PlatformPage() {
  const t = useTranslations();
  const [chapters, setChapters] = useState<PlatformChapter[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch("/api/platform/chapters")
      .then(async (res) => (res.ok ? setChapters(await readJson<PlatformChapter[]>(res)) : setFailed(true)))
      .catch(() => setFailed(true));
  }, []);

  const replace = (changed: PlatformChapter) => setChapters((all) => all?.map((chapter) => (chapter.id === changed.id ? changed : chapter)) ?? null);

  if (failed) return <FormError>{t("manage.platform.loadFailed")}</FormError>;
  if (!chapters) return <LoadingText>{t("manage.platform.loading")}</LoadingText>;

  return (
    <div>
      <PageHeader
        title={t("manage.platform.title")}
        description={t("manage.platform.description")}
        actions={
          <ButtonLink href="/manage/platform/new">{t("manage.platform.new")}</ButtonLink>
        }
      />
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {chapters.map((chapter) => (
          <Card key={chapter.id} size="sm" className="flex flex-col">
            <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="break-words font-headline font-bold text-primary text-lg case-ui tracking-ui">{chapter.fullName}</h2>
                <p className="mt-1 text-sm text-gray-600 break-all">{chapter.domains.at(0)?.hostname ?? t("manage.platform.domains.none")}</p>
              </div>
              <div className="flex flex-wrap gap-2 sm:shrink-0 sm:flex-nowrap">
                <ButtonLink href={`/manage/platform/${chapter.id}`} variant="outline" size="sm" aria-label={`${t("manage.platform.open")}: ${chapter.fullName}`}>{t("manage.platform.open")}</ButtonLink>
                <StatusAction chapter={chapter} onChange={replace} />
              </div>
            </div>
            <div className="mt-auto pt-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t-ui border-line pt-3 text-sm text-gray-700">
                <StatusBadge status={chapter.status} />
                {chapter.status === "DRAFT" && <span className="font-bold text-ink">{t(chapter.ready ? "manage.platform.ready" : "manage.platform.todo")}</span>}
                {chapter.current && <span>{t("manage.platform.current")}</span>}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
