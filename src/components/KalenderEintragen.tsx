import { buttonClassName } from "@/components/ui/Button";

interface KalenderEintragenProps {
  aktionId: string;
  className?: string;
}

/**
 * Links, um eine Aktion in den eigenen Kalender zu übernehmen: als .ics-Datei
 * (iPhone, Mac, Outlook, Thunderbird) oder in Google Kalender (Android, wo
 * die Kalender-App keine .ics-Dateien öffnet).
 */
export default function KalenderEintragen({ aktionId, className = "" }: KalenderEintragenProps) {
  const id = encodeURIComponent(aktionId);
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
