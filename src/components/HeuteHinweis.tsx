"use client";

import { heuteInBerlin } from "@/lib/aktion-zeit";

/**
 * Hinweis im Aktionsformular, wenn das Datum heute ist: Erinnerungen und die
 * Liste fuer die Ansprechperson gehen am Vortag raus, eine Aktion am selben
 * Tag bekommt beides nicht.
 */
export default function HeuteHinweis({ datum }: { datum: string }) {
  if (datum !== heuteInBerlin()) return null;
  return (
    <p className="text-sm text-gray-600">
      Diese Aktion ist heute. Erinnerungen an die Angemeldeten und die Liste für die Ansprechperson
      werden am Vortag verschickt, für diese Aktion also nicht. Wer sich angemeldet hat, siehst du
      in der Aktionsliste unter „Anmeldungen“.
    </p>
  );
}
