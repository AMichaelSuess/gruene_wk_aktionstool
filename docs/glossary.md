# Glossary: UI terms and code terms

The user interface is German; everything else is English: identifiers, file and
folder names, routes, database names, API error messages, comments, test titles,
commit messages and developer docs. This table maps the German term a user sees to the English term
the code uses. Use the English term in code even where the UI says something else,
and add a row when a new domain term comes up.

`src/__tests__/naming/german-names.test.ts` fails on German outside the UI; its word
list is `src/__tests__/naming/german-words.ts`.

## What stays German

- Text users see: page content, labels, buttons, form errors, emails, Excel headers
  and sheet names, the Signal text, calendar entries
- The guide for campaign experts (`docs/anleitung-wahlkampfexperten.*`)
- Golden masters that record the UI (`e2e/golden/`, `src/__tests__/golden/`), but not
  their file names
- Applied migrations (`prisma/migrations/`), which can't change

API error messages (`error`, validation `details`) are English, like any other API
field; the page that shows an error writes its own German text. Today the API still
returns German messages (`"Nicht autorisiert"`) that several pages display as they
are; they change with the remaining renames.

Comments may quote the UI: write the German text in quotes (`"Speichern"`), as the
naming test ignores quoted text.

## Spelling

American English (`color`, `behavior`), except `cancelled`, which follows the
`CANCELLED` status. Enum values are upper-case English; the UI shows German labels
for them (`src/lib/kategorien.ts`, `STATUS_LABELS` in `src/lib/excel.ts`).

## Terms

"Schema" marks terms fixed by `prisma/schema.prisma` and the API responses. The other
terms are for the code that still uses German names.

### Actions and signups

| UI (German) | Code (English) | Notes |
|---|---|---|
| Aktion | action | `Action`, table `actions`. Schema |
| Anmeldung, anmelden | signup, sign up | `Signup`, table `signups`, route `/signup`. Schema |
| Abmeldung, abmelden | unsubscribe | Volunteer withdraws their own signup via the email link; `EmailType.UNSUBSCRIBE`, route `/unsubscribe`. Schema |
| Absage, absagen, abgesagt | cancellation, cancel, cancelled | Action is cancelled for everyone; `ActionStatus.CANCELLED`, `EmailType.CANCELLATION`. Schema |
| Änderung, ändern, geändert | change, changed | `ActionStatus.CHANGED`, `EmailType.CHANGE`. Schema |
| aktiv | active | `ActionStatus.ACTIVE`. Schema |
| Titel, Beschreibung | title, description | Schema |
| Datum, Startzeit, Endzeit | date, startTime, endTime | Schema |
| Adresse, Koordinaten | address, coordinates | `latitude`, `longitude`. Schema |
| Ansprechperson | contact | `contactName`, `contactEmail`, `contactPhone`. Schema |
| max. Teilnehmende | maxParticipants | Schema |
| Kategorie | category | `ActionCategory`. Schema |
| Haustür | CANVASSING | Schema |
| Flyern | FLYERING | Schema |
| Infostand, Stände | INFO_STAND, info stands | Schema (enum); `staende` in the statistics becomes `infoStands` |
| Plakatieren | POSTERING | Schema |
| Diskussion | DISCUSSION | Schema |
| Sonstiges | OTHER | Schema |
| Vorname, Nachname, Telefon | firstName, lastName, phone | Schema |
| Signal-Name | signalName | Schema |
| Tageszeit (Filter) | time of day | `timeOfDay` |
| Meine Aktionen | my signups | route `/my-signups` |
| eigene / fremde Aktion | own / foreign action | as in `keepsOwnTeam`, `removesForeignTeam` |
| Link teilen | share link | |
| Auswahl, Vorauswahl | selection, preselection | |

### Districts and teams

| UI (German) | Code (English) | Notes |
|---|---|---|
| Wahlkreis, Stadtbezirk | district | Same entity, the UI label is configurable (`WAHLKREIS_LABEL` → `DISTRICT_LABEL`); `District`, table `districts`. Schema |
| Nummer (des Wahlkreises) | number | Schema |
| alle Wahlkreise | all districts | `districtId: null`. Schema |
| Team | team | Schema |
| Kreisverband (KV) | chapter | The local party organization running an instance |

### People and accounts

| UI (German) | Code (English) | Notes |
|---|---|---|
| Freiwillige | volunteer | Signs up without an account |
| Expert*in | expert | `Role.EXPERT`. Schema |
| Admin | admin | `Role.ADMIN`. Schema |
| Benutzer*in, Nutzer*in | user | Schema |
| Rolle | role | Schema |
| Konto, eigenes Konto | account | route `/manage/account` |
| Passwort | password | Schema |

### Emails

| UI (German) | Code (English) | Notes |
|---|---|---|
| Anmeldebestätigung | signup confirmation | `EmailType.CONFIRMATION`. Schema |
| Erinnerung | reminder | `EmailType.REMINDER`. Schema |
| Tagesübersicht | daily summary | `EmailType.DAILY_SUMMARY`. Schema |
| Änderungs-Mail, Absage-Mail | change email, cancellation email | |
| Versandprotokoll | email log | `EmailLog`. Schema |
| Empfänger*in, gesendet am | recipient, sent at | `recipientEmail`, `sentAt`. Schema |

### Statistics, import and export

| UI (German) | Code (English) | Notes |
|---|---|---|
| Statistik, Auswertung | statistics | route `/manage/statistics` |
| archivierte Statistik | action statistic | `ActionStatistic`, `archivedAt`. Schema |
| Anzahl Anmeldungen | signup count | `signupCount`. Schema |
| Kennzahl | metric | |
| Kalenderwoche (KW) | calendar week | `week` where unambiguous |
| Vorlage | template | Excel import template |
| Zeile, Spalte | row, column | |
| in den Kalender eintragen | add to calendar | |

### Privacy and legal

| UI (German) | Code (English) | Notes |
|---|---|---|
| Datenschutz, Datenschutzerklärung | privacy, privacy policy | route `/privacy` |
| Datenschutzbeauftragte*r (DSB) | data protection officer | `dpo` |
| Aufsichtsbehörde | supervisory authority | |
| Impressum | imprint | route `/imprint` |
| anonymisiert | anonymized | |
| Initialen | initials | |
