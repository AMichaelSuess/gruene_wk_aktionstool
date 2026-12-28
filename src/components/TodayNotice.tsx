"use client";

import { useTranslations } from "next-intl";
import { todayInBerlin } from "@/lib/action-time";

/**
 * Notice in the action form when the date is today: reminders and the list
 * for the contact go out the day before, so an action on the same day gets
 * neither.
 */
export default function TodayNotice({ date }: { date: string }) {
  const t = useTranslations("manage");
  if (date !== todayInBerlin()) return null;
  return (
    <p className="text-sm text-gray-600">{t("todayNotice")}</p>
  );
}
