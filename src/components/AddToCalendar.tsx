import { useLocale, useTranslations } from "next-intl";
import ButtonLink from "@/components/ui/ButtonLink";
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
      <ButtonLink size="sm" href={downloadPath(locale, `/api/actions/${id}/calendar`)}>
        📆 {t("add")}
      </ButtonLink>
      {/* New tab: Google cannot be opened in an iframe (embed) */}
      <ButtonLink
        href={downloadPath(locale, `/api/actions/${id}/calendar/google`)}
        target="_blank"
        rel="noopener noreferrer"
        variant="secondary"
        size="sm"
      >
        {t("google")}
      </ButtonLink>
    </div>
  );
}
