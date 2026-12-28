import type { Settings } from "@/lib/api";
import { districtWords } from "@/lib/district-label";

export type FieldName = keyof Settings["settings"];

interface Field {
  name: FieldName;
  label: string;
  hint?: string;
  /** Default: one line of text. "lines": a list with one entry per line */
  kind?: "email" | "number" | "text-block" | "lines";
  /** A select; the values are strings, see toForm() and fromForm() in page.tsx */
  options?: { value: string; label: string }[];
  required?: boolean;
  /** May stay empty, although there is no default for it */
  optional?: boolean;
  /** The whole width of the card */
  wide?: boolean;
}

interface Section {
  title: string;
  description?: string;
  fields: Field[];
}

const both = (type: "ELECTORAL_DISTRICT" | "CITY_DISTRICT") => {
  const { singular, plural } = districtWords({ districtType: type });
  return `${singular} / ${plural}`;
};

export const SECTIONS: Section[] = [
  {
    title: "Name und Aussehen",
    fields: [
      { name: "fullName", label: "Voller Name", hint: "Kopfzeile, Fußzeile, E-Mails", required: true, wide: true },
      { name: "shortName", label: "Kurzer Name", hint: "auf Handys und in Betreffzeilen", required: true },
      {
        name: "theme",
        label: "Design",
        hint: "Farben, Schrift und Logo der Seiten und E-Mails",
        options: [
          { value: "BRUTALIST", label: "Grünes Design" },
          { value: "EMERALD", label: "Kampagne Leipzig 2027" },
        ],
      },
      { name: "heroTitleDe", label: "Überschrift der Startseite", hint: "nur im Design „Kampagne Leipzig 2027“", wide: true },
      { name: "heroTextDe", label: "Text der Startseite", hint: "nur im Design „Kampagne Leipzig 2027“", kind: "text-block", wide: true },
    ],
  },
  {
    title: "E-Mails",
    fields: [
      { name: "senderName", label: "Absendername", required: true },
      { name: "subtitle", label: "Zeile über dem Namen", hint: "im Kopf jeder E-Mail", required: true },
      { name: "teamNames", label: "Wer unterschreibt", hint: "unter „Viele Grüße“", wide: true },
    ],
  },
  {
    title: "Kontakt und Impressum",
    fields: [
      { name: "legalName", label: "Rechtlicher Name", hint: "Impressum, Datenschutzerklärung", required: true, wide: true },
      { name: "responsibleBody", label: "Verantwortlich", hint: "Impressum, Unterschrift in E-Mails", required: true, wide: true },
      { name: "addressStreet", label: "Straße und Hausnummer", required: true, wide: true },
      { name: "addressPostalCode", label: "Postleitzahl", required: true },
      { name: "addressCity", label: "Ort", required: true },
      { name: "contactEmail", label: "E-Mail-Adresse für Fragen", kind: "email", required: true },
      { name: "websiteUrl", label: "Website", required: true },
      { name: "imprintUrl", label: "Link zum Impressum", hint: "mit https://", required: true, wide: true },
    ],
  },
  {
    title: "Karte und Gebiete",
    fields: [
      { name: "districtType", label: "Gebiete heißen", options: (["ELECTORAL_DISTRICT", "CITY_DISTRICT"] as const).map((value) => ({ value, label: both(value) })) },
      {
        name: "showDistrictNumbers",
        label: "Nummern der Gebiete",
        options: [
          { value: "true", label: "Anzeigen" },
          { value: "false", label: "Nicht anzeigen" },
        ],
      },
      { name: "geocodingCity", label: "Stadt für die Suche nach Adressen", hint: "wird an jede Adresse angehängt", required: true, wide: true },
      { name: "mapLatitude", label: "Kartenmitte: Breitengrad", hint: "z. B. 51.3397", kind: "number", required: true },
      { name: "mapLongitude", label: "Kartenmitte: Längengrad", hint: "z. B. 12.3731", kind: "number", required: true },
      { name: "mapZoom", label: "Zoomstufe der Karte", hint: "1 bis 19, eine Stadt etwa 12", kind: "number", required: true },
    ],
  },
  {
    title: "Ansprechperson für Datenschutz",
    description: "Lass entweder alle Felder leer oder gib die ganze Adresse an, dazu eine E-Mail-Adresse oder ein Kontaktformular.",
    fields: [
      { name: "dpoName", label: "Name der*des Datenschutzbeauftragten", wide: true },
      { name: "dpoStreet", label: "Straße der*des Datenschutzbeauftragten", optional: true, wide: true },
      { name: "dpoPostalCode", label: "Postleitzahl der*des Datenschutzbeauftragten", optional: true },
      { name: "dpoCity", label: "Ort der*des Datenschutzbeauftragten", optional: true },
      { name: "dpoEmail", label: "E-Mail der*des Datenschutzbeauftragten", kind: "email", optional: true },
      { name: "dpoPhone", label: "Telefon der*des Datenschutzbeauftragten", optional: true },
      { name: "dpoContactUrl", label: "Kontaktformular der*des Datenschutzbeauftragten", hint: "mit https://", optional: true, wide: true },
    ],
  },
  {
    title: "Datenschutzerklärung",
    fields: [
      { name: "privacyPolicyDate", label: "Stand der Datenschutzerklärung", hint: "Jahr und Monat, z. B. 2026-10", wide: true },
      { name: "supervisoryAuthorityName", label: "Name der Aufsichtsbehörde", required: true, wide: true },
      { name: "supervisoryAuthorityStreet", label: "Straße der Aufsichtsbehörde", required: true, wide: true },
      { name: "supervisoryAuthorityPostalCode", label: "Postleitzahl der Aufsichtsbehörde", required: true },
      { name: "supervisoryAuthorityCity", label: "Ort der Aufsichtsbehörde", required: true },
      { name: "supervisoryAuthorityPhone", label: "Telefon der Aufsichtsbehörde", required: true },
      { name: "supervisoryAuthorityEmail", label: "E-Mail der Aufsichtsbehörde", kind: "email", required: true },
      { name: "supervisoryAuthorityUrl", label: "Website der Aufsichtsbehörde", hint: "mit https://", required: true, wide: true },
    ],
  },
  {
    title: "Anmeldeformular auf anderen Websites",
    description: "Nur diese Websites dürfen das Anmeldeformular einer Aktion einbetten. Alle anderen blockiert der Browser.",
    fields: [
      { name: "embedDomains", label: "Erlaubte Websites", hint: "eine pro Zeile, z. B. https://www.example.org", kind: "lines", optional: true, wide: true },
    ],
  },
];

export const FIELDS = SECTIONS.flatMap((section) => section.fields);
export const FIELD_LABELS = Object.fromEntries(FIELDS.map(({ name, label }) => [name, label]));
