"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import { useChapter } from "@/components/ChapterProvider";
import { useLabels } from "@/components/useLabels";
import PageHeader from "@/components/PageHeader";
import { readJson, type Statistics } from "@/lib/api";
import { downloadPath } from "@/lib/download-locale";

type Stats = Statistics;

export default function AdminPage() {
  const locale = useLocale();
  const t = useTranslations();
  const chapter = useChapter();
  const { districtWords } = useLabels();
  // Experts get the same page, the API returns only their teams
  const { data: session } = useSession();
  const isAdmin = session?.user.role === "ADMIN";
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch("/api/statistics")
      .then((r) => readJson<Stats>(r))
      .then(setStats)
      .catch(() => undefined);
  }, []);

  if (!stats) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">{t("manage.statistics.loading")}</div>
      </div>
    );
  }

  const signupsByDistrict = stats.signupsByDistrict ?? [];
  const infoStandsByTeam = stats.infoStandsByTeam ?? [];
  const signupsByTeam = stats.signupsByTeam ?? [];
  const byCalendarWeek = stats.byCalendarWeek ?? [];

  const maxSignupsDistrict = Math.max(...signupsByDistrict.map((w) => w.count), 1);
  const maxInfoStandsTeam = Math.max(...infoStandsByTeam.map((t) => t.count), 1);
  const maxSignupsTeam = Math.max(...signupsByTeam.map((t) => t.count), 1);
  const maxInfoStandsWeek = Math.max(...byCalendarWeek.map((k) => k.infoStands), 1);
  const maxSignupsWeek = Math.max(...byCalendarWeek.map((k) => k.signups), 1);

  return (
    <div>
      <PageHeader
        title={isAdmin ? t("manage.statistics.overall") : t("manage.statistics.ownTeams")}
        description={!isAdmin && t("manage.statistics.ownTeamsHint")}
        actions={
          // Plain link: the export is a file download, not a page navigation
          isAdmin && (
            <a
              href={downloadPath(locale, "/api/statistics/export")}
              className="inline-flex items-center justify-center rounded-button px-4 py-2 text-base bg-primary text-white font-bold case-ui tracking-ui border-ui border-line shadow-ui hover:shadow-ui-sm hover:press-sm hover:bg-hover-primary hover:text-hover-primary-ink active:shadow-none active:press transition-all focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus"
            >
              {t("manage.statistics.export")}
            </a>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <StatCard label={t("manage.statistics.totalActions")} value={stats.totalActions} icon="📋" />
        <StatCard
          label={t("manage.statistics.totalSignups")}
          value={stats.totalSignupsOverall ?? stats.totalSignups ?? 0}
          icon="👥"
        />
        <StatCard
          label={t("manage.statistics.upcoming")}
          value={stats.upcomingActions}
          icon="🗓️"
        />
        <StatCard
          label={t("manage.statistics.past")}
          value={stats.pastActions}
          icon="📅"
        />
        <StatCard
          label={t("manage.statistics.cancelled")}
          value={stats.cancelledActions ?? 0}
          icon="🚫"
        />
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>{t("manage.statistics.signupsByDistrict", { type: chapter.districtType })}</CardTitle>
          </CardHeader>
          <div className="space-y-3">
            {signupsByDistrict.map((item) => (
              <div key={item.number ?? "all"} className="flex items-center gap-3">
                {chapter.showDistrictNumbers && (
                  <span className="text-sm font-bold text-primary w-6">
                    {item.number}
                  </span>
                )}
                <span className="text-sm text-gray-600 w-40">{item.district ?? districtWords.all}</span>
                <StatBar count={item.count} max={maxSignupsDistrict} fillClass="bg-success" inkClass="text-white" />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("manage.statistics.standsByTeam")}</CardTitle>
          </CardHeader>
          <div className="space-y-3">
            {infoStandsByTeam.map((item) => (
              <div key={item.team} className="flex items-center gap-3">
                <span className="text-sm text-gray-600 w-40 shrink-0 truncate">
                  {item.team}
                </span>
                <StatBar count={item.count} max={maxInfoStandsTeam} fillClass="bg-highlight" inkClass="text-highlight-ink" />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("manage.statistics.signupsByTeam")}</CardTitle>
          </CardHeader>
          <div className="space-y-3">
            {signupsByTeam.map((item) => (
              <div key={item.team} className="flex items-center gap-3">
                <span className="text-sm text-gray-600 w-40 shrink-0 truncate">
                  {item.team}
                </span>
                <StatBar count={item.count} max={maxSignupsTeam} fillClass="bg-info" inkClass="text-white" />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("manage.statistics.standsByWeek")}</CardTitle>
          </CardHeader>
          <div className="space-y-3">
            {byCalendarWeek.length === 0 ? (
              <p className="text-sm text-gray-500">{t("manage.statistics.none")}</p>
            ) : (
              byCalendarWeek.map((item) => (
                <div
                  key={`${item.year}-${item.week}`}
                  className="flex items-center gap-3"
                >
                  <span className="text-sm font-bold text-primary w-16 shrink-0">
                    {t("manage.statistics.week", { week: String(item.week).padStart(2, "0") })}
                  </span>
                  <StatBar count={item.infoStands} max={maxInfoStandsWeek} fillClass="bg-primary" inkClass="text-white" />
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("manage.statistics.signupsByWeek")}</CardTitle>
          </CardHeader>
          <div className="space-y-3">
            {byCalendarWeek.length === 0 ? (
              <p className="text-sm text-gray-500">{t("manage.statistics.none")}</p>
            ) : (
              byCalendarWeek.map((item) => (
                <div
                  key={`${item.year}-${item.week}`}
                  className="flex items-center gap-3"
                >
                  <span className="text-sm font-bold text-primary w-16 shrink-0">
                    {t("manage.statistics.week", { week: String(item.week).padStart(2, "0") })}
                  </span>
                  <StatBar count={item.signups} max={maxSignupsWeek} fillClass="bg-success" inkClass="text-white" />
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function StatBar({
  count,
  max,
  fillClass,
  inkClass,
}: {
  count: number;
  max: number;
  fillClass: string;
  inkClass: string;
}) {
  return (
    <div className="flex-1 bg-gray-100 rounded-full h-6 overflow-hidden">
      {count > 0 ? (
        <div
          className={`${fillClass} h-full rounded-full flex items-center justify-end px-2`}
          style={{ width: `${Math.max((count / max) * 100, 10)}%` }}
        >
          <span className={`text-xs ${inkClass} font-bold`}>{count}</span>
        </div>
      ) : (
        <div className="h-full flex items-center px-2">
          <span className="text-xs text-gray-500 font-bold">0</span>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, icon }: { label: string; value: number; icon: string }) {
  return (
    <Card>
      <div className="flex items-center gap-3">
        <span className="text-3xl">{icon}</span>
        <div>
          <p className="text-2xl font-bold text-primary">{value}</p>
          <p className="text-sm text-gray-500">{label}</p>
        </div>
      </div>
    </Card>
  );
}
