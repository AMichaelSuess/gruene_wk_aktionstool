/**
 * The action categories in display order, the same values as the Prisma enum
 * `ActionCategory`. Their names are in messages/*.json, see src/lib/labels.ts.
 */
export const CATEGORY_VALUES = ["CANVASSING", "FLYERING", "INFO_STAND", "POSTERING", "DISCUSSION", "OTHER"] as const;

export type CategoryValue = (typeof CATEGORY_VALUES)[number];

export function isCategoryValue(value: unknown): value is CategoryValue {
  return CATEGORY_VALUES.some((k) => k === value);
}

/**
 * Tolerant input recognition for the Excel import and URL parameters.
 * Accepts enum values ("CANVASSING", also the former "HAUSTUER"), the labels of every language ("Haustür", "Info stand")
 * and spellings without umlauts ("Haustuer"), all case-insensitive.
 * Returns `null` for unknown values.
 */
export function parseCategory(value: unknown): string | null {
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
    case "door-to-door":
    case "door to door":
    case "haustuer":
    case "haustuere":
    case "haustuerwahlkampf":
      return "CANVASSING";
    case "flyering":
    case "handing out flyers":
    case "flyers":
    case "flyern":
    case "flyer":
    case "flyer verteilen":
      return "FLYERING";
    case "info_stand":
    case "info stand":
    case "info stands":
    case "infostand":
    case "infostaende":
    // Former category "Straße", now called "Infostand".
    case "strasse":
    case "strassenwahlkampf":
      return "INFO_STAND";
    case "postering":
    case "putting up posters":
    case "posters":
    case "plakatieren":
    case "plakate":
    case "plakatierung":
      return "POSTERING";
    case "discussion":
    case "discussions":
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
