"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import Button from "@/components/ui/Button";
import { useChapter } from "@/components/ChapterProvider";
import { useLabels } from "@/components/useLabels";
import PageHeader from "@/components/PageHeader";
import { readJson, type AdminDistrict } from "@/lib/api";

type District = AdminDistrict;

export default function DistrictsPage() {
  const t = useTranslations();
  const chapter = useChapter();
  const { districtWords: words } = useLabels();
  const [districts, setDistricts] = useState<District[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/districts")
      .then((r) => readJson<District[]>(r))
      .then((data) => {
        setDistricts(data);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return <div className="text-gray-500">{t("manage.districts.loading", { type: chapter.districtType })}</div>;
  }

  return (
    <div>
      <PageHeader title={words.plural} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {districts.map((dist) => (
          <div
            key={dist.id}
            className="bg-white rounded-card border-ui border-line p-4 shadow-ui"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-headline font-bold text-primary text-lg case-ui tracking-ui">
                  {words.singular} {chapter.showDistrictNumbers ? dist.number : dist.name}
                </h3>
                {chapter.showDistrictNumbers && <p className="text-sm text-gray-700 mt-1">{dist.name}</p>}
              </div>
              <Link href={`/manage/districts/${dist.id}`}>
                <Button variant="outline" size="sm">{t("manage.edit")}</Button>
              </Link>
            </div>
            <div className="flex gap-4 mt-3 text-sm text-gray-700 border-t-ui border-line pt-3">
              <span>👥 {t("manage.teamsCount", { count: dist._count.teams })}</span>
              <span>📋 {t("manage.actionsCount", { count: dist._count.actions })}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
