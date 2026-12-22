/**
 * German words the naming check looks for. Everything except the user
 * interface is English: identifiers, file names, comments, test titles and
 * developer docs. UI text lives in string literals and isn't checked.
 *
 * Words are matched after splitting camelCase, snake_case and kebab-case and
 * after transliterating umlauts (ä → ae), so "anmeldungenCount" matches
 * "anmeld*". A trailing "*" matches the word as a prefix; leave it out for
 * short words that start English words too (e.g. "liste" vs "listen").
 * A word that is German and English alike ("tag", "stand", "rand", "basis")
 * doesn't belong here.
 *
 * The list holds the German words this codebase has used. When a review
 * finds a German word that slipped through, add it here.
 */
export const GERMAN_WORDS = [
  // Domain (see docs/glossary.md)
  "aktion*", "anmeld*", "abmeld*", "wahlkreis*", "ansprechperson*", "kategor*", "teilnehm*",
  "beschreib*", "bestaetig*", "aender*", "geaender*", "absag*", "abgesag*", "erinner*",
  "uebersicht*", "tagesuebersicht*", "statistik*", "datenschutz*", "freiwillig*", "wahlkampf*",
  "kreisverband*", "stadtbezirk*", "bezirk*", "staende", "infostand*", "infotisch*", "haustuer*",
  "plakat*", "flyern", "diskussion*", "sonstig*", "termin*", "veranstaltung*", "mitglied*",
  "experte", "experten", "aufsicht*", "dsb", "impressum", "kw", "wk", "kat", "anm", "akt",
  // Data and UI terms
  "vorname*", "nachname*", "telefon*", "adresse*", "nummer*", "titel", "datum", "daten*", "zeit*",
  "startzeit*", "endzeit*", "tageszeit*", "tagszeit*", "uhrzeit*", "kalender*", "woche*",
  "wochentag*", "monat*", "jahr*", "stunde*", "sekunde*", "tage", "tagen", "tages*", "heute",
  "gestern", "morgen", "mitternacht*", "abend*", "mittag*", "vormittag*", "nachmittag*",
  "koordinat*", "karte*", "ort", "orte", "passwort*", "benutzer*", "nutzer*", "konto*",
  "rolle", "rollen", "zugriff*", "sitzung*", "kontakt*", "hinweis*", "fehler*", "fehlgeschlagen",
  "warnung*", "meldung*", "ergebnis*", "zeile*", "spalte*", "tabelle*", "seite", "seiten", "liste",
  "eintrag*", "eingabe*", "formular*", "vorlage*", "datei*", "pfad*", "inhalt*", "zustand*",
  "auswahl*", "vorauswahl*", "auswertung*", "kennzahl*", "anzahl*", "zaehl*", "gesamt*",
  "summe*", "anzeige*", "ansicht*", "vorschau*", "nachricht*", "betreff*", "empfaenger*",
  "empfang*", "absender*", "anhang*", "anhaenge*", "steuerzeichen*", "zeichen", "woerter",
  "absaetze", "laenge", "grenze*", "stempel*", "zeitpunkt*", "zeitraum*", "beispiel*", "felder",
  "feld", "wert", "werte", "typ", "ziel*", "punkt*", "ende", "inaktiv*", "aktiv", "aktive*",
  "oeffentlich*", "sichtbar*", "anonymisier*", "anonym", "initialen", "praefix*", "treffer*", "variablen",
  "einstellung*", "berechtigung*", "verwaltung*", "gruppe*", "schaltflaeche*",
  // Verbs and participles
  "loesch*", "geloesch*", "speicher*", "gespeichert*", "bearbeit*", "aktualisier*", "erstell*",
  "pruef*", "geprueft*", "versend*", "verschick*", "gesendet*", "teilen", "teile", "geteilt*",
  "teilbar*", "eintragen", "anzeigen", "entfern*", "behalten", "begonnen", "benachrichtig*",
  "importier*", "angelegt*", "angemeldet*", "sperren", "gesperrt*", "versuch*", "erlaubt*",
  "erwartet*", "uebernommen*", "ausgeblendet*", "entfallen*", "vergangen*", "normalisier*",
  "falten", "lade", "laden", "ragt", "heraus", "schlaegt", "fehl", "abbrechen", "zurueck",
  "schliessen", "oeffnen", "hinzufueg*", "suche*", "sortier*", "gueltig*", "ungueltig*",
  "unerwartet*", "bestehend*", "unbekannt*", "verfuegbar*", "moeglich*", "ungefaehr*",
  // Adjectives and other content words
  "aktuell*", "bisherig*", "eigen*", "fremd*", "gemeinsam*", "lokal*", "lokale", "voll", "breit",
  "breite", "leer*", "neu", "neue", "neuer", "neues", "neuen", "alle", "allen", "meine", "viele",
  "doppelt*", "einzeilig*", "mehrzeilig*", "anderer", "andere", "anderen", "interne", "internen", "ost",
  "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag", "sonntag", "januar",
  "februar", "maerz", "mai", "juni", "juli", "oktober", "dezember", "uhr", "anfrage*",
  "auftrag*", "zusammenfass*", "siehe", "setzen", "gesetzt", "anwenden", "bleibt", "bleiben",
  "erhalten", "liefert", "zeigt", "gehoert", "enthaelt", "fehlt", "kommt", "geht", "steht",
  "macht", "laeuft", "sollte*", "wuerde*", "koennte*", "muesste*",
  // Function words
  "und", "oder", "aber", "sondern", "denn", "doch", "der", "das", "den", "dem", "des", "ein",
  "eine", "einen", "einem", "einer", "eines", "ist", "sind", "wird", "werden", "wurde", "wurden",
  "worden", "nicht", "kein", "keine", "keinen", "mit", "fuer", "auf", "bei", "beim", "nach",
  "von", "vom", "zum", "zur", "zu", "im", "sich", "auch", "nur", "noch", "schon", "wenn", "dass",
  "weil", "damit", "sonst", "ueber", "unter", "ohne", "haben", "kann", "koennen", "muss",
  "muessen", "soll", "sollen", "darf", "aus", "wie", "als", "mehr", "hier", "dann", "jetzt",
  "bis", "gibt", "bzw", "sowie", "jede", "jeder", "jedes", "diese", "dieser", "dieses", "diesem",
  "diesen", "immer", "nie", "beide", "einmal", "wieder", "erst", "danach", "vorher", "trotzdem",
  "dabei", "daher", "dafuer", "davon", "darin", "darauf", "dort", "selbst", "weiter", "wer",
  "welche", "welcher", "ob", "sein", "seine", "ihre", "ihr", "uns", "bereits", "zwar", "etwa",
  "ganz", "gerade", "oft", "genau", "gleich", "nun", "neben", "zwischen", "gegen",
  "durch", "statt", "laut", "vor", "seit", "ab", "sowohl", "falls", "sobald", "solange", "am",
  "ihn", "ihm", "ihnen", "deren", "dessen", "worauf", "wobei", "womit",
];

/**
 * English function words. Prose counts as German when it has more German
 * words than these: an English comment may mention a German identifier,
 * a German one has hardly any English function words.
 */
const ENGLISH_WORDS = new Set([
  "the", "a", "an", "of", "to", "is", "are", "was", "were", "be", "been", "being", "it", "its",
  "this", "that", "these", "those", "with", "for", "from", "by", "on", "at", "as", "and", "or",
  "not", "no", "if", "when", "but", "can", "cannot", "only", "each", "every", "which", "who",
  "what", "has", "have", "had", "does", "do", "than", "then", "there", "their", "they", "them",
  "we", "you", "into", "out", "up", "all", "any", "some", "would", "should", "will", "must",
  "may", "without", "after", "before", "until", "while", "because", "about", "also", "just",
  "same", "own", "other", "still", "yet", "once", "how", "why", "here", "more", "most", "such",
  "both", "either", "via", "against", "where", "whose", "never", "always", "too", "very",
]);

/** Names removed before checking prose: the party ("BÜNDNIS 90/DIE GRÜNEN") and the app ("Aktionskoordination"). */
const PROPER_NOUNS = /\b(bündnis|buendnis|grünen|gruenen|grüne|gruene|aktionskoordination)\b/giu;

const exact = new Set(GERMAN_WORDS.filter((w) => !w.endsWith("*")));
const prefixes = GERMAN_WORDS.filter((w) => w.endsWith("*")).map((w) => w.slice(0, -1));

export function transliterate(word: string): string {
  return word.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
}

/** Splits "anmeldungenCount", "aktion_teams" or "aktion-zeit" into lower-case words. */
export function words(name: string): string[] {
  return name
    .replace(/([a-zäöüß0-9])([A-ZÄÖÜ])/g, "$1 $2")
    .replace(/([A-ZÄÖÜ]+)([A-ZÄÖÜ][a-zäöüß])/g, "$1 $2")
    .split(/[^A-Za-zÄÖÜäöüß]+/)
    .filter(Boolean)
    .map(transliterate);
}

export function isGermanWord(word: string): boolean {
  return exact.has(word) || prefixes.some((p) => word.startsWith(p));
}

/** An identifier or file name is German if one of its words is. */
export function isGermanName(name: string): boolean {
  return /[äöüßÄÖÜ]/.test(name) || words(name).some(isGermanWord);
}

/**
 * Whether a comment, test title or doc paragraph is written in German.
 * Quoted text ("Speichern", „Absagen“, `aktionId`), link targets and URLs
 * are removed first: an English comment may quote the German UI.
 */
export function isGermanProse(text: string): boolean {
  const prose = text
    .replace(/`[^`]*`/g, " ")
    .replace(/"[^"\n]*"|„[^“\n]*“|“[^”\n]*”|«[^»\n]*»/g, " ")
    .replace(/\]\([^)]*\)/g, "]")
    .replace(/\bhttps?:\/\/\S+/g, " ")
    .replace(PROPER_NOUNS, " ");
  const tokens = words(prose);
  const german = tokens.filter(isGermanWord).length + (/[äöüßÄÖÜ]/.test(prose) ? 1 : 0);
  const english = tokens.filter((t) => ENGLISH_WORDS.has(t)).length;
  return german > english;
}
