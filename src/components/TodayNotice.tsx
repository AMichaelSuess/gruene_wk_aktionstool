"use client";

import { todayInBerlin } from "@/lib/action-time";

/**
 * Notice in the action form when the date is today: reminders and the list
 * for the contact go out the day before, so an action on the same day gets
 * neither.
 */
export default function TodayNotice({ date }: { date: string }) {
  if (date !== todayInBerlin()) return null;
  return (
    <p className="text-sm text-gray-600">
      Diese Aktion ist heute. Erinnerungen an die Angemeldeten und die Liste für die Ansprechperson
      werden am Vortag verschickt, für diese Aktion also nicht. Wer sich angemeldet hat, siehst du
      in der Aktionsliste unter „Anmeldungen“.
    </p>
  );
}
