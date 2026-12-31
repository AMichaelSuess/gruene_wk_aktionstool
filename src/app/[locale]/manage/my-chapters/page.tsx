"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import LoadError from "@/components/LoadError";
import PageHeader from "@/components/PageHeader";
import { readJson, type MyChapter } from "@/lib/api";
import LoadingText from "@/components/ui/LoadingText";
import ButtonLink from "@/components/ui/ButtonLink";
import Card from "@/components/ui/Card";

/** The chapters the person can log in to, to switch between them. The menu shows it to people with several */
export default function MyChaptersPage() {
  const t = useTranslations("manage.myChapters");
  const [chapters, setChapters] = useState<MyChapter[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    fetch("/api/me/chapters")
      .then(async (res) => {
        if (res.ok) setChapters(await readJson<MyChapter[]>(res));
        setFailed(!res.ok);
      })
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  function renderList() {
    if (failed) return <LoadError onRetry={load} />;
    if (!chapters) return <LoadingText>{t("loading")}</LoadingText>;
    return (
      <Card size="none">
        <ul className="divide-y-ui divide-line">
        {chapters.map(({ name, url, current }) => (
          <li key={url} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 min-h-16 px-4 py-3">
            <div className="min-w-0">
              <p className="font-bold text-ink break-words">{name}</p>
              <p className="text-sm text-gray-600 break-all">{new URL(url).host}</p>
            </div>
            {current ? (
              <span className="text-sm text-gray-700">{t("current")}</span>
            ) : (
              // Each chapter has its own address, so this leaves the site
              <ButtonLink href={url} variant="outline" size="sm" aria-label={t("switchTo", { name })}>{t("switch")}</ButtonLink>
            )}
          </li>
        ))}
        </ul>
      </Card>
    );
  }

  return (
    <div>
      <PageHeader title={t("title")} description={t("description")} />
      {renderList()}
    </div>
  );
}
