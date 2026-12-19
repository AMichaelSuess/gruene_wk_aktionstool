/**
 * Today's date in Berlin as "YYYY-MM-DD". The server runs in UTC, where the
 * day changes one or two hours later than in Berlin.
 */
export function heuteInBerlin(now: Date = new Date()): string {
  return now.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
}

/**
 * Whether an Aktion has already started, compared in Berlin local time.
 *
 * `datum` holds the calendar day of the Aktion; `startzeit` is "HH:MM" local
 * time. Used to hide started actions from the public list and to refuse
 * signups for them.
 */
export function hatBegonnen(
  aktion: { datum: Date | string; startzeit: string },
  now: Date = new Date()
): boolean {
  const currentDate = heuteInBerlin(now);
  const currentTime = now.toLocaleTimeString("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
  }); // HH:MM
  const aktionDate = new Date(aktion.datum).toLocaleDateString("sv-SE", {
    timeZone: "Europe/Berlin",
  });

  if (aktionDate > currentDate) return false;
  if (aktionDate === currentDate) return aktion.startzeit <= currentTime;
  return true;
}
