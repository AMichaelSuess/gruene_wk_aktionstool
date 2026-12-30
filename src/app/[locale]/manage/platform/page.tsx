"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import PageHeader from "@/components/PageHeader";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import { readJson, type PlatformChapter } from "@/lib/api";
import StatusAction from "./StatusAction";
import StatusBadge from "./StatusBadge";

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
  if (!chapters) return <div className="text-gray-500">{t("manage.platform.loading")}</div>;

  return (
    <div>
      <PageHeader
        title={t("manage.platform.title")}
        description={t("manage.platform.description")}
        actions={
          <Link href="/manage/platform/new">
            <Button>{t("manage.platform.new")}</Button>
          </Link>
        }
      />
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {chapters.map((chapter) => (
          <div key={chapter.id} className="bg-white rounded-card border-ui border-line p-4 shadow-ui flex flex-col">
            <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="break-words font-headline font-bold text-primary text-lg case-ui tracking-ui">{chapter.fullName}</h2>
                <p className="mt-1 text-sm text-gray-600 break-all">{chapter.domains.at(0)?.hostname ?? t("manage.platform.domains.none")}</p>
              </div>
              <div className="flex flex-wrap gap-2 sm:shrink-0 sm:flex-nowrap">
                <Link href={`/manage/platform/${chapter.id}`}>
                  <Button variant="outline" size="sm" aria-label={`${t("manage.platform.open")}: ${chapter.fullName}`}>{t("manage.platform.open")}</Button>
                </Link>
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
          </div>
        ))}
      </div>
    </div>
  );
}
