import { buttonClassName } from "@/components/ui/Button";

interface AddToCalendarProps {
  actionId: string;
  className?: string;
}

/**
 * Links, um eine Aktion in den eigenen Kalender zu übernehmen: als .ics-Datei
 * (iPhone, Mac, Outlook, Thunderbird) oder in Google Kalender (Android, wo
 * die Kalender-App keine .ics-Dateien öffnet).
 */
export default function AddToCalendar({ actionId, className = "" }: AddToCalendarProps) {
  const id = encodeURIComponent(actionId);
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      <a href={`/api/actions/${id}/calendar`} className={buttonClassName("primary", "sm")}>
        📆 In meinen Kalender eintragen
      </a>
      {/* Neuer Tab: Google lässt sich nicht in einem iframe (Einbettung) öffnen */}
      <a
        href={`/api/actions/${id}/calendar/google`}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClassName("secondary", "sm")}
      >
        Google Kalender
      </a>
    </div>
  );
}
