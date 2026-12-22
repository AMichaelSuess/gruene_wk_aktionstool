/**
 * Bezeichnung für die Gebietseinheit, nach der Aktionen gefiltert werden.
 * Default: "Wahlkreis" (Berlin-Mitte). Für andere Wahlen z. B. "Stadtbezirk".
 *
 * NEXT_PUBLIC_WAHLKREIS_LABEL         – Einzahl, z. B. "Stadtbezirk"
 * NEXT_PUBLIC_WAHLKREIS_LABEL_PLURAL  – Mehrzahl (Default: Einzahl + "e")
 * NEXT_PUBLIC_WAHLKREIS_LABEL_SHORT   – Kurzform für enge Stellen
 *                                       (Default: "WK" bzw. die Einzahl, wenn eine eigene gesetzt ist)
 * NEXT_PUBLIC_WAHLKREIS_NUMMERN       – "false", wenn die Gebiete keine Nummern tragen
 *                                       (z. B. Leipziger Stadtbezirke). Die Oberfläche zeigt dann
 *                                       nur Namen; die Nummer bestimmt intern nur die Reihenfolge.
 *
 * Eine Aktion ohne Wahlkreis gilt für alle Gebiete ("Alle Stadtbezirke").
 */

export const DEFAULT_DISTRICT_LABEL = "Wahlkreis";

export interface DistrictLabels {
  singular: string;
  plural: string;
  short: string;
}

export function parseDistrictLabels(
  singular: string | undefined,
  plural: string | undefined,
  short: string | undefined,
): DistrictLabels {
  const custom = singular?.trim();
  if (!custom) {
    return {
      singular: DEFAULT_DISTRICT_LABEL,
      plural: plural?.trim() || "Wahlkreise",
      short: short?.trim() || "WK",
    };
  }
  return {
    singular: custom,
    plural: plural?.trim() || `${custom}e`,
    short: short?.trim() || custom,
  };
}

// NEXT_PUBLIC_*-Variablen müssen wörtlich referenziert werden, damit Next.js sie einbettet
const labels = parseDistrictLabels(
  process.env.NEXT_PUBLIC_DISTRICT_LABEL || process.env.NEXT_PUBLIC_WAHLKREIS_LABEL,
  process.env.NEXT_PUBLIC_DISTRICT_LABEL_PLURAL || process.env.NEXT_PUBLIC_WAHLKREIS_LABEL_PLURAL,
  process.env.NEXT_PUBLIC_DISTRICT_LABEL_SHORT || process.env.NEXT_PUBLIC_WAHLKREIS_LABEL_SHORT,
);

export const DISTRICT_LABEL = labels.singular;
export const DISTRICT_LABEL_PLURAL = labels.plural;
export const DISTRICT_LABEL_SHORT = labels.short;
/** Anzeige für Aktionen ohne Wahlkreis, z. B. "Alle Stadtbezirke" */
export const ALL_DISTRICTS_LABEL = allDistrictsLabel(labels);
export const SHOW_DISTRICT_NUMBERS = parseShowNumbers(process.env.NEXT_PUBLIC_DISTRICT_NUMBERS || process.env.NEXT_PUBLIC_WAHLKREIS_NUMMERN);

export function parseShowNumbers(value: string | undefined): boolean {
  return !["false", "0", "nein", "no", "off"].includes(value?.trim().toLowerCase() ?? "");
}

/** Wert der Option "Alle Stadtbezirke" in Auswahlfeldern; die API bekommt dafür null */
export const ALL_DISTRICTS_VALUE = "all";

/** Optionen für das Auswahlfeld einer Aktion: alle Wahlkreise einzeln, dann "Alle Stadtbezirke" */
export function districtOptions(districts: (DistrictDisplay & { id: string })[]) {
  return [
    ...districts.map((dist) => ({ value: dist.id, label: formatDistrict(dist) })),
    { value: ALL_DISTRICTS_VALUE, label: ALL_DISTRICTS_LABEL },
  ];
}

/** Auswahlfeld → API: "all" wird null, "" (nichts gewählt) bleibt "" und scheitert an der Validierung */
export function districtIdForApi(value: string): string | null {
  return value === ALL_DISTRICTS_VALUE ? null : value;
}

export function allDistrictsLabel(labels: DistrictLabels): string {
  return `Alle ${labels.plural}`;
}

interface DistrictDisplay {
  number: number;
  name: string;
}

/** "3: Ost" bzw. nur "Ost", wenn die Gebiete keine Nummern tragen; ohne Wahlkreis "Alle Stadtbezirke" */
export function formatDistrict(dist: DistrictDisplay | null, withNumber = SHOW_DISTRICT_NUMBERS): string {
  if (!dist) return ALL_DISTRICTS_LABEL;
  return withNumber ? `${dist.number}: ${dist.name}` : dist.name;
}

/** "WK 3: Charité, …" bzw. "Stadtbezirk Ost"; ohne Wahlkreis "Alle Stadtbezirke" */
export function formatDistrictWithLabel(
  dist: DistrictDisplay | null,
  label = DISTRICT_LABEL_SHORT,
  withNumber = SHOW_DISTRICT_NUMBERS,
): string {
  if (!dist) return ALL_DISTRICTS_LABEL;
  return `${label} ${formatDistrict(dist, withNumber)}`;
}

function normalize(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

function regexEscape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Steht in einer Excel-Zelle "alle" bzw. "Alle Stadtbezirke"? Dann gilt die
 * Aktion für alle Wahlkreise.
 */
export function isAllDistricts(value: number | string | null | undefined): boolean {
  if (typeof value !== "string") return false;
  const text = normalize(value);
  return [
    "alle",
    normalize(ALL_DISTRICTS_LABEL),
    normalize(allDistrictsLabel(parseDistrictLabels(undefined, undefined, undefined))),
  ].includes(text);
}

/**
 * Findet den Wahlkreis zu einer Excel-Zelle. Erlaubt sind die Nummer ("3"),
 * der Name ("Ost", Groß-/Kleinschreibung egal) und die Schreibweisen der
 * Oberfläche und Exporte ("Stadtbezirk Ost", "WK 3", "3: Charité, …").
 */
export function findDistrict<T extends DistrictDisplay>(
  value: number | string | null | undefined,
  districts: T[],
): T | undefined {
  if (typeof value === "number") return districts.find((dist) => dist.number === value);

  const text = normalize(value ?? "");
  if (!text) return undefined;

  const byName = (t: string) => districts.find((dist) => normalize(dist.name) === t);
  const prefixes = [...new Set([DISTRICT_LABEL, DISTRICT_LABEL_SHORT, DEFAULT_DISTRICT_LABEL, "WK"])]
    .map((p) => regexEscape(normalize(p)))
    .join("|");
  const withoutLabel = text.replace(new RegExp(`^(${prefixes})\\.?\\s+`), "");

  const matches = byName(text) ?? byName(withoutLabel);
  if (matches) return matches;

  const number = withoutLabel.match(/^(\d+)(?=$|\s*[:–-])/);
  return number ? districts.find((dist) => dist.number === Number(number[1])) : undefined;
}
