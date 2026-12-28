import { useLocale, useTranslations } from "next-intl";
import { buttonClassName } from "@/components/ui/Button";
import { downloadPath } from "@/lib/download-locale";

interface AddToCalendarProps {
  actionId: string;
  className?: string;
}

/**
 * Links to add an action to your own calendar: as an .ics file (iPhone,
 * Mac, Outlook, Thunderbird) or in Google Calendar (Android, where the
 * calendar app does not open .ics files).
 */
export default function AddToCalendar({ actionId, className = "" }: AddToCalendarProps) {
  const t = useTranslations("shared.calendar");
  const locale = useLocale();
  const id = encodeURIComponent(actionId);
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      <a href={downloadPath(locale, `/api/actions/${id}/calendar`)} className={buttonClassName("primary", "sm")}>
        📆 {t("add")}
      </a>
      {/* New tab: Google cannot be opened in an iframe (embed) */}
      <a
        href={downloadPath(locale, `/api/actions/${id}/calendar/google`)}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClassName("secondary", "sm")}
      >
        {t("google")}
      </a>
    </div>
  );
}
