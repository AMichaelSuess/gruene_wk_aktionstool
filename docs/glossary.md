# Glossary: UI terms and code terms

The user interface is in German and English; everything else is English: identifiers, file and
folder names, routes, database names, API error messages, comments, test titles,
commit messages and developer docs. This table maps the German term a user sees to the English term
the code uses. The English UI uses the same term unless the notes say something else. Use the English
term in code even where the UI says something else, and add a row when a new domain term comes up.

`src/__tests__/naming/german-names.test.ts` fails on German in the code, the comments and the docs; its
word list is `src/__tests__/naming/german-words.ts`.

## Where the texts are

Text users see is in `messages/de.json` and `messages/en.json`: page content, labels, buttons, form errors,
emails, Excel headers and sheet names, the Signal text, calendar entries. ESLint fails on text written
directly into a page or component. Outside the message files, on purpose:

- The legal pages: one component per language (`privacy-policy-de.tsx`, `privacy-policy-en.tsx`, …)
- The consent texts in `src/lib/consent.ts`, which are versioned
- The texts of a campaign in `src/lib/theme-texts.ts`

## What stays German

- Words the app has to understand: category and district names in Excel files, old names of environment
  variables, values in old links (`GERMAN_TEXTS` in `src/__tests__/naming/scan.ts` lists the files)
- The guide for campaign experts (`docs/anleitung-wahlkampfexperten.*`)
- Golden masters that record the German UI (`e2e/golden/`, `src/__tests__/golden/`), but not
  their file names
- Applied migrations (`prisma/migrations/`), which can't change

API error messages (`error`) are English, like any other API field, and come with a
`code` (and for validation errors `issues`); the page that shows an error gets
the text in its own language from `apiErrorText()` from `useErrorText()` (`src/lib/error-text.ts`).

Comments may quote the UI: write the German text in quotes (`"Speichern"`), as the
naming test ignores quoted text.

## Spelling

American English (`color`, `behavior`), except `cancelled`, which follows the
`CANCELLED` status. Enum values are upper-case English; the UI shows labels
for them in the language of the page (section `enums` in `messages/*.json`).

## Terms

"Schema" marks terms fixed by `prisma/schema.prisma` and the API responses. The other
terms are for the code that still uses German names.

### Actions and signups

| UI (German) | Code (English) | Notes |
|---|---|---|
| Aktion | action | `Action`, table `actions`. Schema |
| Wahlkampfaktion | campaign action | Only in UI text, in code `action` |
| Anmeldung, anmelden | signup, sign up | `Signup`, table `signups`, route `/signup`. Schema |
| Abmeldung, abmelden | unsubscribe | English UI: "cancel your signup", because "log out" is also "abmelden". Volunteer withdraws their own signup via the email link; `EmailType.UNSUBSCRIBE`, route `/unsubscribe`. Schema |
| Absage, absagen, abgesagt | cancellation, cancel, cancelled | Action is cancelled for everyone; `ActionStatus.CANCELLED`, `EmailType.CANCELLATION`. Schema |
| wieder aktivieren | reactivate | A cancelled action takes place after all; back to `ActionStatus.ACTIVE`, emails are logged as `EmailType.CHANGE` |
| Änderung, ändern, geändert | change, changed | `ActionStatus.CHANGED`, `EmailType.CHANGE`. Schema |
| aktiv | active | `ActionStatus.ACTIVE`. Schema |
| Titel, Beschreibung | title, description | Schema |
| Datum, Startzeit, Endzeit | date, startTime, endTime | Schema |
| Adresse, Koordinaten | address, coordinates | `latitude`, `longitude`. Schema |
| Ansprechperson | contact | `contactName`, `contactEmail`, `contactPhone`. Schema |
| max. Teilnehmende | maxParticipants | Schema |
| Kategorie | category | `ActionCategory`. Schema |
| Haustür | CANVASSING | English UI: "Door-to-door". Schema |
| Flyern | FLYERING | English UI: "Handing out flyers". Schema |
| Infostand, Stände | INFO_STAND, info stands | Schema (enum); `staende` in the statistics becomes `infoStands` |
| Plakatieren | POSTERING | English UI: "Putting up posters". Schema |
| Diskussion | DISCUSSION | Schema |
| Sonstiges | OTHER | Schema |
| Vorname, Nachname, Telefon | firstName, lastName, phone | Schema |
| Signal-Name | signalName | Schema |
| Tageszeit (Filter) | time of day | `timeOfDay` |
| Meine Anmeldungen | my signups | `/manage/my-signups`, `/api/me/signups`; `/my-signups` is the link in emails that leads there |
| eigene / fremde Aktion | own / foreign action | as in `keepsOwnTeam`, `removesForeignTeam` |
| Link teilen | share link | |
| Auswahl, Vorauswahl | selection, preselection | |

### Districts and teams

| UI (German) | Code (English) | Notes |
|---|---|---|
| Wahlkreis, Stadtbezirk | district | Same entity, `Chapter.districtType` decides the UI label. English UI: "electoral district" (short: "District 3") and "city district". `District`, table `districts`. Schema |
| Nummer (des Wahlkreises) | number | Schema |
| alle Wahlkreise | all districts | `districtId: null`. Schema |
| bezirksweit | team without a district | `districtId: null` of a team. English UI: "Whole area" |
| Team | team | Schema |
| Kreisverband (KV) | chapter | English UI: "local chapter". The local party organization running an instance. `Chapter`; its settings are on its page under "Kreisverbände", `/manage/platform/[id]`. Every team, district, action and signup belongs to one (`chapterId`). Schema |
| (not shown) | domain, hostname | Address of a chapter, `ChapterDomain`; one is the primary one. Schema |
| (not shown) | draft, live, archived | `Chapter.status`: `DRAFT` until all required settings are there. Schema |

### People and accounts

| UI (German) | Code (English) | Notes |
|---|---|---|
| (not shown) | membership, member | What an account is in one chapter: role, status and teams. `Membership`, table `memberships`; `Member` (`src/lib/members.ts`) is an account together with one. Schema |
| Plattform-Admin | platform admin | `User.platformAdmin`, not a role; the user list shows them in every chapter |
| Meine Kreisverbände | my chapters | `/manage/my-chapters`, `/api/me/chapters`; in the menu of people with several chapters |
| Kreisverbände | platform | The page for all chapters, `/manage/platform`, `/api/platform/…`; only for a "Plattform-Admin" (`platformAdmin`) |
| Entwurf, Live, Archiviert | draft, live, archived | Status of a chapter, `ChapterStatus`. Schema |
| Live schalten, Archivieren, Wieder öffnen | go live, archive, reopen | `PUT /api/platform/chapters/[id]/status` |
| Hauptadresse | primary domain | `ChapterDomain.isPrimary`. Schema |
| Betrieb der Plattform | operator | `OPERATOR_NAME`, `operatorOf()` |
| Konto auch hier nutzen | join | With an account from another chapter: `joinChapter()`, `POST /api/accounts/join` |
| Entfernen (Benutzer*in) | remove | Ends the membership; the account is deleted only with the last one. `endMembership()`, `DELETE /api/users/[id]` |
| Freiwillige | volunteer | Signs up without an account or has one with `Role.VOLUNTEER`. Schema |
| Konto anlegen, Konto löschen | create an account, delete an account | Only volunteers do it themselves; `POST /api/accounts`, `DELETE /api/me` |
| Einwilligung (in das Konto) | consent | `consentAt`, `consentVersion`, texts in `src/lib/consent.ts`. Schema |
| zuletzt angemeldet | last active | `lastActiveAt`. Schema |
| Konto behalten | keep the account | Answer to the notice about an inactive account; `/login/keep-account`, `POST /api/accounts/keep` |
| Ankündigung, Erinnerung (Löschung) | deletion notice, deletion reminder | `deletionNoticeSentAt`, `deletionReminderSentAt`, `EmailType.ACCOUNT_DELETION_NOTICE`. Schema |
| Expert*innen und Admins | staff | Everyone who manages actions, `isStaff()` |
| Expert*in | expert | `Role.EXPERT`. Schema |
| Admin | admin | `Role.ADMIN`. Schema |
| Benutzer*in, Nutzer*in | user | Schema |
| Rolle | role | Schema |
| Konto, eigenes Konto | account | route `/manage/account` |
| Passwort | password | Schema |
| Interner Bereich | internal area | The pages under `/manage` |
| Anmelden, Login (im internen Bereich) | log in, login | Not "sign up": that is a volunteer's signup for an action |
| Anmelde-Link, "Link zum Anmelden" | login link | Link in the login email; its token is a `LoginToken`, table `login_tokens`. Schema |
| "Auf diesem Gerät 30 Tage lang nur nach dem Passwort fragen" | trusted browser, trust | `src/lib/trusted-browser.ts` |
| Einladung, "Link für neues Passwort" | invitation, password link | Sent by an admin; its token is a `PasswordToken`, table `password_tokens`, `EmailType.PASSWORD_LINK`. Schema |
| vorläufiges Passwort | temporary password | From the emergency script, followed by `mustChangePassword`. Schema |

### Emails

| UI (German) | Code (English) | Notes |
|---|---|---|
| Anmeldebestätigung | signup confirmation | `EmailType.CONFIRMATION`. Schema |
| Erinnerung | reminder | `EmailType.REMINDER`. Schema |
| Tagesübersicht | daily summary | `EmailType.DAILY_SUMMARY`. Schema |
| Änderungs-Mail, Absage-Mail | change email, cancellation email | |
| E-Mail mit dem Link zum Anmelden | login link email | `EmailType.LOGIN_LINK`. Schema |
| Hinweis zum Konto (neues Passwort, neue Adresse) | account notice | `EmailType.ACCOUNT_NOTICE`. Schema |
| Sprache einer Person oder Anmeldung | locale | `User.locale`, `Signup.locale`, type `Language` (`DE`, `EN`); the code uses `Locale` (`de`, `en`). Schema |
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
