/**
 * Zentrale Konfiguration der Aktions-Kategorien.
 * Die Werte entsprechen dem Prisma-Enum `ActionCategory`.
 */

export interface KategorieConfig {
  value: string;
  label: string;
}

export const KATEGORIEN: KategorieConfig[] = [
  { value: "CANVASSING", label: "Haustür" },
  { value: "FLYERING", label: "Flyern" },
  { value: "INFO_STAND", label: "Infostand" },
  { value: "POSTERING", label: "Plakatieren" },
  { value: "DISCUSSION", label: "Diskussion" },
  { value: "OTHER", label: "Sonstiges" },
];

export const KATEGORIE_VALUES = ["CANVASSING", "FLYERING", "INFO_STAND", "POSTERING", "DISCUSSION", "OTHER"] as const;

export type KategorieValue = (typeof KATEGORIE_VALUES)[number];

export function isKategorieValue(value: unknown): value is KategorieValue {
  return KATEGORIE_VALUES.some((k) => k === value);
}

export function kategorieLabel(value: string | null | undefined): string {
  if (!value) return "";
  const found = KATEGORIEN.find((k) => k.value === value);
  return found ? found.label : value;
}

/**
 * Tolerante Eingabe-Erkennung für Excel-Import und URL-Parameter.
 * Akzeptiert Enum-Werte ("CANVASSING", auch die früheren "HAUSTUER"), deutsche Labels ("Haustür", "Infostand")
 * sowie umlautfreie Schreibweisen ("Haustuer") — jeweils case-insensitiv.
 * Gibt bei unbekannten Werten `null` zurück.
 */
export function parseKategorie(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  const normalized = String(value)
    .trim()
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss");

  if (!normalized) return null;

  switch (normalized) {
    case "canvassing":
    case "haustuer":
    case "haustuere":
    case "haustuerwahlkampf":
      return "CANVASSING";
    case "flyering":
    case "flyern":
    case "flyer":
    case "flyer verteilen":
      return "FLYERING";
    case "info_stand":
    case "infostand":
    case "infostaende":
    // Frühere Kategorie "Straße" — heißt jetzt "Infostand".
    case "strasse":
    case "strassenwahlkampf":
      return "INFO_STAND";
    case "postering":
    case "plakatieren":
    case "plakate":
    case "plakatierung":
      return "POSTERING";
    case "discussion":
    case "diskussion":
    case "diskussionen":
    case "diskussionsrunde":
    case "diskussionsveranstaltung":
    case "podium":
    case "podien":
    case "podiumsdiskussion":
    case "wahlpodium":
    case "wahlpodien":
      return "DISCUSSION";
    case "other":
    case "sonstiges":
    case "sonstige":
      return "OTHER";
    default:
      return null;
  }
}
