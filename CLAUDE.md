# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Campaign action coordination platform ("Aktionskoordination") for BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte. Manages campaign actions, volunteer signups, Excel import/export, and email notifications.

**The UI is German and English, everything else is English**: identifiers, file names, database, comments, test titles, docs. `docs/glossary.md` maps the German UI terms to the English code terms; `src/__tests__/naming/german-names.test.ts` fails on German outside the UI: identifiers, file names, comments, test titles and developer docs (its baseline `german-baseline.json` is empty and can only shrink). German UI text in a comment or doc goes in double quotes, which the test ignores. The texts of the UI are in `messages/de.json` and `messages/en.json`: German text in the code fails the naming test, text of any language written into a page or component fails ESLint.

## Development Commands

This fork runs natively (no DDEV): Node.js 24 via nvm (`.nvmrc`) and a shared local PostgreSQL 17 container on `localhost:5432` (database `gruene_aktionen`).

```bash
npm run dev -- -p 3200                        # Start Next.js dev server (VS Code task "Dev: Next.js" auto-starts it)
npm run build                                 # Production build
npm run check                                 # typecheck + lint + vitest + db:check-migrations + test:isolation at the same time (tools/check.mjs): run after every change
npm run db:check-migrations                   # schema.prisma must match the migrations (own <db>_shadow database)
npm run test:isolation                        # calls every API route with the IDs of another chapter (own throwaway database)
npm run db:rehearse-migrations                # upgrades invented data in production's state on throwaway databases
npm run naming:baseline                       # rewrite the naming test's baseline (refuses to add German)
npm run typecheck                             # tsc --noEmit (vitest does not type-check)
npm run lint                                  # ESLint, fails on any warning
npm test                                      # Run all tests (vitest)
npm run e2e                                   # End-to-end tests (Playwright, own DB and port 3300)
npx prisma migrate dev --name <n>             # Create migration, then run "npx prisma generate"
npx prisma migrate reset                      # Empty the DB, then "npx prisma db seed" fills it
npx prisma studio --port 3201                 # DB browser
npm run db:login-link -- <email>              # print a login link (--reset-password also sets a new password, --chapter <hostname> with several chapters)
npm run db:platform-admin -- <email>          # make someone a platform admin (--remove, --new-address <email>); tells the others by email
npm run db:delete-chapter -- <hostname>       # what deleting a draft or archived chapter would remove; --confirm does it
npm run db:check-settings                     # check .env the way the container does before it starts
npm run worktree -- new <name>                # second working copy with its own branch, database and ports (remove <name> deletes it)
```

Run a single test file:
```bash
npx vitest run src/__tests__/security/route-access.test.ts
```

The app runs at `http://localhost:3200`, the address in `NEXTAUTH_URL` at the first start; after that the table `chapter_domains` counts. Names like `leipzig.localhost:3200` work without DNS, once they are in it.

Test credentials (after seeding):
- Admin: `admin@gruene-mitte.de` / `admin1234`
- Expert: `expert@gruene-mitte.de` / `expert1234`
- Second, invented chapter (`prisma/demo-chapter.ts`) at `http://musterstadt.localhost:3200`: `admin@musterstadt.example` and `expert@musterstadt.example`, same passwords

The login needs a link from an email plus the password. In development the dev server also prints the link to its console.

## Architecture

**Stack:** Next.js 16 (App Router) · TypeScript · PostgreSQL + Prisma · NextAuth.js v5 · Tailwind CSS v4 · nodemailer/SMTP (email) · ExcelJS

### Route Structure

Page URLs are English in both languages: plural lists, `/new`, `/[id]`, sub-lists under their parent.

Every page has a language prefix, `/de/…` or `/en/…` (`src/app/[locale]/`); the API has none. The addresses below are written without it. `src/proxy.ts` redirects addresses without a prefix and keeps the query, so old links, embeds and QR codes work; it never builds a target from anything but the path. The first match decides: `User.locale` (from the session), the cookie `language`, the browser, the default language of the chapter; for `/embed/…` only the last one. Rules:

- Only the choice on "Mein Konto" (`LanguageCard`, `PUT /api/me/language`) saves a language, in the account and the cookie. Opening an address in another language never does, and visitors without an account get no cookie: the privacy policy says so.

- Pages and components take `Link`, `useRouter`, `usePathname` and `redirect` from `@/i18n/navigation` and log out with `useLogOut()` (enforced by ESLint); paths in the code have no prefix. Links outside of a page (emails) use `localePath()` from `src/i18n/locales.ts`.
- Code that compares paths uses `splitPath()`. `isEmbedPath()` (`src/lib/csp.ts`) and the `X-Frame-Options` rule in `next.config.ts` must match the same paths: `csp-header.test.ts` checks both with one list.
- Which text uses which language, and why it works this way: `docs/implementation/languages.md` (update it when that changes).

- `src/app/[locale]/(public)/` — public pages: `/` (action list), `/signup?actions=…`, `/unsubscribe?token=…` (the link in emails), `/my-signups?email=…` (link in emails: to `/manage/my-signups` or the login), `/privacy`, `/imprint`, `/closed` (only in an archived chapter); `[...missing]` shows `not-found.tsx` (status 404) for every address without a page
- `src/app/[locale]/(auth)/` — `/login` (address), `/login/confirm#token=…` (link in the login email: password for staff, a button for volunteers, "Konto anlegen" for everyone else), `/login/set-password#token=…` (link in an invitation or reset, chooses a password), `/login/create-account#token=…` ("Konto anlegen" in the confirmation of a signup), `/login/keep-account#token=…` ("Konto behalten" for an inactive volunteer account)
- `src/app/[locale]/embed/` — `/embed/actions/[id]`, sign-up form for iframes
- `src/app/[locale]/manage/` — internal area (login required): `/manage/actions` (`/new`, `/[id]`, `/[id]/signups`), `/manage/statistics`, `/manage/users` for experts and admins; `/manage/my-signups`, `/manage/my-chapters` (switch the chapter, in the menu of people with several) and `/manage/account` for everyone with an account, the only pages for volunteers; `/manage/teams` and `/manage/users/new|[id]` for admins only; `/manage/platform` (all chapters: `/new`, `/[id]` with settings, districts and addresses; `/showcase` every UI component in both themes, English only) for platform admins only (enforced in `src/proxy.ts`)
- `src/app/api/` — REST endpoints: auth, action CRUD, export (Excel/Signal), upload, cron jobs

API routes (English, resource-style; response fields follow the Prisma model, request bodies the schemas in `src/lib/validators.ts`):
- `/api/actions` — list (public with `?public=true`), create, `PATCH` bulk category; `/api/actions/[id]` read/update, `DELETE` = hard delete without emails (ADMIN); `POST /api/actions/[id]/cancel` sets CANCELLED and emails the volunteers, `POST …/reactivate` brings it back before it starts and emails them again (editing a cancelled action does neither); `GET /api/actions/[id]/calendar` (public) returns the action as an .ics file, `…/calendar/google` redirects to Google Calendar with it filled in
- `/api/actions/[id]/signups` — signups of one action, `DELETE …/signups/[signupId]` (EXPERT+)
- `/api/actions/export`, `/api/actions/import`, `/api/actions/import-template` — Excel/Signal export, Excel import and template (EXPERT+)
- `/api/signups` — public sign-up; `/api/signups/lookup` and `/api/signups/unsubscribe` — unsubscribe via cancelToken (POST, token in the body); `/api/signups/export` — export signups (EXPERT+)
- `/api/statistics`, `/api/statistics/export` — statistics (experts: own teams)
- `/api/login-links` — first login step: emails a link, same answer for every address; `/api/login-links/lookup` — what the page behind a link asks for (read-only)
- `/api/password-links/lookup`, `/api/password-links/redeem` — the page behind an invitation or reset link: whose password it is (read-only), set it; `POST /api/users/[id]/password-link` emails one (ADMIN)
- `POST /api/accounts/join` — someone with an account from another chapter joins this one as a volunteer, with a login link (public)
- `POST /api/accounts` — "Konto anlegen" with a login link or the link from a signup confirmation (public); `/api/accounts/lookup` — what to fill in behind the latter (read-only); `POST /api/accounts/keep` — "Konto behalten" with the signed link from the deletion notice (public)
- `/api/me`, `/api/me/password`, `/api/me/language`, `/api/me/teams` — own account, `GET /api/me` also fills in the signup form; `DELETE /api/me` deletes it in every chapter (volunteers only); `GET /api/me/chapters` — the chapters of the person, for "Meine Kreisverbände"
- `/api/me/signups`, `PATCH`/`DELETE /api/me/signups/[signupId]` — "Meine Anmeldungen": signups with the email address of the account (every role, only the own ones, others answer 404)
- `/api/users`, `/api/users/[id]` — list (experts: members of their teams; ADMIN: everyone in the chapter; both also get the platform admins, without details), the page filters it, read/create/update (ADMIN); `POST` with an address that has an account adds a membership, same answer; `DELETE` ends the membership, and the account with the last one
- `/api/teams`, `/api/teams/[id]` — list (ADMIN also gets the district and counts), create/update/delete (ADMIN)
- `/api/districts` — public list; they are changed with the settings of the chapter
- `/api/platform/chapters` — list, create a draft; `/[id]`, `/[id]/settings` (with the districts, addresses and defaults, replaced as a whole), `/[id]/status` (go live, archive, reopen) — platform admins, any chapter
- `/api/cron/daily-summary`, `/api/cron/cleanup-signups`, `/api/cron/cleanup-accounts`, `/api/cron/send-reminders` — cron jobs

### Data Model

Core entities in `prisma/schema.prisma` (English names in Prisma and the database; tables are snake_case plural via `@@map`, e.g. `actions`, `signups`; the UI term in brackets, see `docs/glossary.md`):
- **User** — an account, the same in every chapter. Role, status and teams are not here but in its memberships; `consentAt`/`consentVersion` (agreed to having an account), `lastActiveAt` (last login or "Konto behalten"), `deletionNoticeSentAt`/`deletionReminderSentAt` (inactive volunteers, cleared on any activity); `firstName`/`lastName` (null for people with one name) are the only stored names, the full name is built by `fullName()` in `src/lib/person-name.ts`; `phone`/`signalName` (voluntary) prefill the signup form; `locale` is the language of the emails to the person (null = never chosen); `platformAdmin` manages all chapters and is an admin of every one, see "Several Chapters"
- **Membership** — an account in one chapter: `role` (ADMIN | EXPERT | VOLUNTEER), `active`; experts belong to Teams via UserTeam, volunteers have no teams. `invitedFirstName`/`invitedLastName`: the name an admin typed for an existing account, shown to admins until the person logs in there
- **ChapterDomain** — the addresses of a chapter, one of them primary
- **Chapter** — the chapter with its settings (exactly one for now, `FIRST_CHAPTER_ID`; the first table with UUIDs as IDs), see "Settings of the chapter"
- **LoginToken** — hash of a link from a login email, valid 15 minutes and once, in one chapter; holds the address, no user ID
- **AccountToken** — hash of the link "Konto anlegen" in a signup confirmation, valid 24 hours and once, in one chapter; holds the address
- **PasswordToken** — hash of a link to choose a password (invitation 7 days, reset 24 hours, once); belongs to a membership and ends with the `sessionVersion` of the user
- **Team** → belongs to a District; linked to Actions many-to-many via ActionTeam (an action can belong to several teams, e.g. a topic team plus a local team)
- **District** (UI: "Wahlkreis") — electoral district
- **Action** (UI: "Aktion") — campaign action with geocoordinates, contact person, status (ACTIVE/CANCELLED/CHANGED), category (CANVASSING/FLYERING/INFO_STAND/POSTERING/DISCUSSION/OTHER)
- **Signup** (UI: "Anmeldung") — volunteer registration, unique per (actionId, email), has `cancelToken` for self-service unsubscribe and `locale` (language of the page used to sign up)
- **EmailLog** — audit trail for sent emails (types: CONFIRMATION, CHANGE, CANCELLATION, DAILY_SUMMARY, UNSUBSCRIBE, REMINDER, LOGIN_LINK, ACCOUNT_NOTICE, PASSWORD_LINK, ACCOUNT_DELETION_NOTICE)
- **ActionStatistic** — snapshot preserved when an action is deleted (for historical reporting)

### Several Chapters

One database holds the data of all chapters; the plan and its state are in `docs/planning/multi-tenancy.md`. No real second chapter has joined yet. The `Host` header of a request decides the chapter (`src/proxy.ts`, `chapterOfHost()`): an unknown host gets a 404 except for `/api/health` and `/api/cron/*`, a second domain redirects to the primary one, and `x-forwarded-host` is never trusted. `currentChapterId()` returns the chapter of the request; jobs and scripts have none and name it. Memberships, teams, districts, actions, signups, the email log, the statistics, their join tables and the tokens of links have a `chapterId`; accounts don't. Links are built with `chapter.origin`, never from the request.

A chapter is `DRAFT` (its host answers 404), `LIVE` or `ARCHIVED`. An archived one has no signups, logins and mail jobs, but its links in sent emails and its clean-up keep working: `src/proxy.ts` lists the few pages and APIs that stay open, everything else leads to `/closed` or answers 410 (`chapterClosed`). `liveChapters()` leaves it out, `openedChapters()` has it. The page "Kreisverbände" (`src/lib/platform-chapters.ts`, settings in `src/lib/chapter-form.ts`) decides what a chapter needs before it goes live; its routes go through `platformRoute()` (`src/lib/platform-route.ts`), refuse with `Refusal` and never return data about volunteers. There is no separate host for it.

Accounts are read as members (`findMember(chapterId, …)`, `asMember()` in `src/lib/members.ts`), which is where role, status and teams come from. Platform admins (`src/lib/platform-admins.ts`) are above the chapters: `asMember()` makes them an admin of every one, whatever memberships they have, and those have no effect meanwhile. Only `prisma/platform-admin.ts` gives or ends the right, and tells the others by email; the first one of a new server comes from `ADMIN_EMAIL`. Code that manages or lists the members of a chapter uses `findStoredMember()` and `MANAGED_IN_CHAPTER`, which leave them out, so nobody can change them in the app. Whatever changes memberships first takes `lockAccount()`. Three safeguards keep chapters apart:

1. **Scoped client:** routes use `const db = await currentDb()` (`src/lib/chapter-db.ts`), which adds the chapter to every filter and every new row, also inside of `db.$transaction()`. It refuses what could lead out of the chapter: `connect`, relations of accounts (`user.teams`), models without a chapter, raw SQL. Lib functions get `db` as a parameter. The unscoped `prisma` from `@/lib/db` is only for accounts, logins, settings and jobs; ESLint refuses it outside of the files in `MAY_USE_UNSCOPED_DATABASE` (`eslint.config.mjs`), and every query there that touches a table with a `chapterId` must name the chapter itself.
2. **Composite foreign keys:** a reference between two such tables includes the `chapterId`, so the database refuses a team or district of another chapter. New rows therefore name it (`chapterId: db.chapterId`), nested ones get it from the relation.
3. **Isolation test** (`src/__tests__/isolation/`): calls every handler as every role with the IDs of a second chapter, on PostgreSQL. A new handler goes into `handlers.ts`; one that is missing fails `npm test`. The parts run at the same time in `npm run check`, GET handlers share their data. A new table with a `chapterId` goes into `CHAPTER_MODELS` and into `TABLES` of the test.

**IDs are UUIDs** in PostgreSQL's type `uuid`. An ID from a request that is no UUID matches nothing in a filter (`withValidIds()`), so it needs no check of its own; IDs that are written are checked first (`teamsExist()`, `districtExists()`). Before December 2026 they were cuids: `src/lib/ids.ts` calculates the UUID from an old ID, `src/proxy.ts` redirects old links to actions, and `Action.legacyId` keeps the UID of calendar entries.

### Key Lib Modules

- `src/lib/auth.ts` — NextAuth config, JWT strategy, role-based session (7 days from login)
- `src/lib/credentials.ts` — the login check, see "Login"; `src/lib/login-link.ts` — tokens of the login emails; `src/lib/trusted-browser.ts` — signed cookie that replaces the email for 30 days
- `src/lib/roles.ts` — what a role may do, in the table `ROLES`: `isStaff()`, `isAdmin()`, `loginMethod()`, which internal pages it may open
- `src/lib/members.ts` — an account as a member of a chapter, invite, join, `loginMethodOf()`; `src/lib/hosts.ts` — how host names are written; `src/lib/smtp.ts` — the connection to the mail server
- `src/lib/consent.ts` — versioned texts of the consent to having an account; `src/lib/delete-account.ts` — `deleteAccount()` deletes or anonymizes an account, `endMembership()` removes it from one chapter; `src/lib/delete-chapter.ts` deletes a chapter, only for `prisma/delete-chapter.ts`; `src/lib/account-cleanup.ts` — inactive volunteer accounts (deadlines, "Konto behalten")
- `src/lib/my-signups.ts` — which signups belong to an account; `src/lib/unsubscribe.ts` — withdraw a signup, shared by the email link and "Meine Anmeldungen"
- `src/lib/require-role.ts` — login and role checks of the API routes, see "Authorization Pattern"
- `src/lib/log.ts` — the log of the server (`log.info("EVENT", { … })`, `logError()`), `src/lib/audit.ts` — `audit()` and `logServerError()`. IDs and counts only, never personal data; `console` is forbidden in `src/`. Levels, events and rules: `docs/implementation/logging.md`
- `src/lib/chapter-db.ts` — the database of one chapter, `src/lib/db.ts` — the one without this limit, see "Several Chapters"; `src/lib/prisma-errors.ts` — `isMissingRow()`, for the answer 404 to an ID that doesn't exist
- `src/lib/email.ts` — sends as the chapter it is given (name, Reply-To), from the address and mail server of the platform, always logs to EmailLog
- `src/lib/email-templates.ts` — HTML email template functions (`signupConfirmationEmail`, `changeEmail`, `cancellationEmail`, `reminderEmail`, `dailySummaryEmail`, `accountDeletionEmail`, `loginLinkEmail`, `invitationEmail`, `passwordLinkEmail`, `passwordChangedEmail`, `emailChangedEmail`). The first parameter is the language of the email; they return `{ subject, html, locale }` for `sendEmail()`
- `src/lib/excel.ts` — ExcelJS import parser (columns, categories and districts in every language) and export generation (Excel + Signal text, language first; English files write dates as `2026-04-15`)
- `src/lib/geocoding.ts` — address-to-coordinates via Nominatim
- `src/lib/validators.ts` — Zod schemas for all models
- `src/lib/api.ts` — types of every API response, derived from the route handlers, and `readJson`
- `src/lib/api-errors.ts` — error codes with their English messages and the validation rules (shared by routes and pages); `src/lib/api-response.ts` builds the error responses (`apiError`, `validationError`); `src/lib/error-text.ts` builds the text pages show for them from the message files
- `src/lib/chapter-settings.ts`, `first-chapter.ts`, `chapter-defaults.ts`, `chapter-schema.ts`, `platform-config.ts` — see "Settings of the chapter"
- `messages/de.json`, `messages/en.json` — the UI texts; English defines the keys. `src/lib/labels.ts` has the names of categories, roles and districts (`useLabels()` in components, `labels(translator(locale), chapter)` on the server); functions in `src/lib` that build text take the translator `t` as their first parameter. The layout of each area hands only its own texts to the browser (`pageMessages(locale, "manage")`: always `common`, `enums`, `fields`, `errors`, `validation`, `shared`, plus the sections named); a text from another section shows up as its key and fails the e2e tests. Client components must not import `src/i18n/messages.ts` or `src/lib/district-match.ts` (all languages at once), only their types
- `/privacy` and `/imprint` have one component per language (`privacy-policy-de.tsx`, `privacy-policy-en.tsx`, …) instead of messages; the German text is the binding one. `src/__tests__/config/legal-pages.test.ts` fails when a paragraph exists in only one of them
- `src/lib/visitor-locale.ts` — the language cookie and the language a browser asks for
- `src/lib/recipient-locale.ts` — `recipientLocales(chapter, emails)`: the language of emails about signups and of the daily summary: the account, then the signup, then `chapter.defaultLocale`; depends on accounts, so call it only after the response to a visitor. Emails to an account use `toLocale(user.locale) ?? chapter.defaultLocale` (`src/lib/language.ts` converts between `DE` and `de`), a login link the page it was requested from
- `src/lib/download-locale.ts` — downloads get their language from the link: `downloadPath(locale, path)` in pages and emails, `downloadLocale(req.url)` in the route; without the parameter they are German
- `src/lib/dates.ts` — `formatDate(locale, date, style)`, every date in words, as the day in Berlin; date-fns only for calculations and the exports
- `src/lib/csp.ts` — Content Security Policy, set by `src/proxy.ts`
- `src/lib/theme.ts` — `themeConfig(name)`, the visual themes: logo, campaign hero, map marker, email palette; `src/lib/theme-texts.ts` — the texts of a campaign hero per language, German where a translation is missing

### Settings of the chapter

Names, contact, imprint, map, theme, district type, data protection officer etc. are in the database and are read at runtime. Nothing is baked into the build, so one image serves every chapter. Full reference: `docs/configuration.md`.

- **Order:** value of the chapter → neutral built-in value (`DEFAULT_SETTINGS`, only for settings that may stay empty). A missing required value in a live or archived chapter stops a production server; there is never a fallback to the values of another chapter, and no variable for a setting.
- **First start:** `prepareSettings()` (`src/lib/startup.ts`, called by `src/instrumentation-node.ts`) fills in the first chapter, Leipzig, with districts and teams from `src/lib/first-chapter.ts` and its address from `NEXTAUTH_URL`. `inviteFirstAdmin()` (`src/lib/first-admin.ts`) then creates the admin in `ADMIN_EMAIL` as a platform admin and emails the invitation, again at every start until an admin has a password. Existing settings are never overwritten. The container checks everything with `prisma/check-settings.ts` before the migrations.
- **Reading them:** server code calls `getChapterSettings()` for the chapter of the request, `getChapterSettings(id)` or `liveChapters()` in jobs (cached for 60 seconds, `forgetChapterSettings()` after a change), server components `getPageSettings()`, client components `useChapter()`, which has only what the browser needs. Lib functions (`excel.ts`, `email-templates.ts`, `geocoding.ts`, …) get the chapter as their first parameter and never read it themselves.
- **Server settings:** the mail server and the sender address of all chapters are variables. Operator, hosting and email provider are in the code (`PLATFORM` in `src/lib/platform-config.ts`), the map tiles in `src/lib/map-config.ts`; `operatorOf(chapter)` is null for the chapter that is the operator itself. Never add a `NEXT_PUBLIC_*` variable: Next.js would bake it into the build.
- **New setting:** column in `Chapter`, `chapter-schema.ts` (its checks are security checks: values end up in links, email HTML and the CSP), `chapter-defaults.ts`, the field in `src/app/[locale]/manage/platform/[id]/fields.ts`, `docs/configuration.md`. `src/lib/chapter-form.ts` reads and saves the form; the map has no field, it follows from the city.
- `npm test` and `npm run build` run in the Docker build and must work without a database: every page renders at request time.

### Theming

The UI is themed. The setting `theme` selects `brutalist` (default, Soft Brutalism in Grüne CI) or `emerald` (Leipzig OBM campaign 2027). The root layout sets `<html data-theme>`; `src/app/globals.css` defines every visual value as a `--t-*` variable per theme and maps them to Tailwind tokens. Email templates read literal colors from `themeConfig(chapter.theme).email`. Full reference: `docs/design/theming.md`; per-theme docs: `docs/design/theme-brutalist.md`, `docs/design/theme-emerald.md`.

### Login

Experts and admins need two steps: a link sent to their address **and** their password. `authorizeCredentials()` checks a password only together with a valid login token or the cookie of a trusted browser; for them there is no login with address and password alone, and none with the link alone. Volunteers have no password: the link and a click are their login. Rules that must stay:

- Role and status are those in the chapter of the address. Sessions, login, account and password links and trusted browsers count in that chapter only.
- A link alone never opens an account that is staff in any chapter (`loginMethodOf()`).
- The role and status in the database decide at login, never the token or the page, and again in the transaction that completes it (`completeLogin()`). A role the app doesn't know can't log in, and neither can an expert or admin without a password.
- A volunteer account is created only by `POST /api/accounts` with a valid login token or account token (`src/lib/account-link.ts`), never by a signup, by requesting or opening a link, or by an admin.
- An account token only creates an account for an address that has none. It never logs in and never gets into the table of the login tokens.
- Inactive volunteer accounts are deleted only after a notice and a reminder were sent; every condition is checked again in the statement that deletes. Staff accounts are never touched. Whatever counts as activity writes `activityFields()`.
- What an account stores is named in the consent texts and in `src/app/[locale]/(public)/privacy/account-sections-de.tsx` and `-en.tsx`: change them together.
- Volunteers never get a password or a trusted browser. A change between volunteer and staff removes the password and raises `sessionVersion`; promotion sends a link to choose one.
- Nobody logs in without consent (`consentAt`), whatever their role. Never change a consent text that was live, add a version. Each language has its own (`CONSENT_VERSIONS` in `src/lib/consent.ts`): the form sends the version it shows, and that one is stored.
- `/api/login-links` answers the same for every address and does everything that depends on the account after the response (`after()`), so text and timing reveal nothing. Only a browser trusted for that address gets another answer. Addresses without an account get an email too, with their own limits; inactive accounts get none.
- Opening a link changes nothing (mail scanners open links). A token is used up by a successful login or 5 wrong passwords.
- An account in several chapters: only a platform admin changes its name or address, an admin removes it only from their own chapter, and no answer tells an admin that it exists elsewhere (exception: changing an address to one that is taken).
- `sessionVersion` goes up when the password or the email address changes, or someone becomes or stops being a volunteer; that ends all sessions and trusted browsers.
- Admins never set or see a password: they send a link to choose one (`src/lib/password-link.ts`), in a table separate from the login links, so neither kind can do the other's job.
- `mustChangePassword` means the person has no password of their own yet (invited, or set by the emergency script). After a login with a password from the script, `pageRedirect()` opens only the account page.

Emergency access without email: `prisma/login-link.ts` (`node dist/login-link.js <email>` in the container). Factors per role, durations, limits and the reasons for all of it: `docs/implementation/login.md` (update it when one of them changes).

### Authorization Pattern

Role checks happen at the API route level and fail closed: a check names who is allowed, never who is restricted (no `if (role === "EXPERT") restrict`), so an unknown role gets nothing. Routes never call `auth()` themselves but one of the functions in `src/lib/require-role.ts`:

- `requireUser()` — any logged-in person, volunteers included, only for their own data
- `requireStaff()` — experts and admins (401 without login, 403 for other roles)
- `requireAdmin()` — admins (401 for everyone else)
- `requirePlatformAdmin()` — platform admins; asks the database on every call, not the session. The right is given with `prisma/platform-admin.ts`, never in the app
- `staffSession()` — public routes that show staff more; `null` for everyone else (volunteers too), who get the public view

All but the last return the session or the error response: `if (session instanceof NextResponse) return session;`. `src/__tests__/security/route-access.test.ts` lists the access level of every handler and calls it as each role; a new handler missing from the list fails the test. `pageRedirect()` in `src/lib/roles.ts` decides which internal pages a role may open; a new page is closed to everyone but staff.

Experts can only access their own team's data (team isolation). `src/proxy.ts` runs for every path but `/_next/`: it guards the internal pages, checks the origin of API requests that change data and sets the Content Security Policy. Only `/embed/…` may be framed, by the websites in the settings.

### API Response Types

Pages never declare the shape of a response themselves. `src/lib/api.ts` derives it from the route handler (`ApiData<typeof GET>`: the body `NextResponse.json()` was given, with `Date` as `string`) and names it (`ActionDetail`, `AdminTeam`, …); pages read the response with `readJson<ActionDetail>(res)`. A field renamed or removed in a route is then a compile error in every page that reads it.

A route that sends different shapes (public vs. full action, admin vs. expert list) must declare its return type as a union of named variants, derived from the Prisma query (`Prisma.ActionGetPayload<{ include: typeof INCLUDE }>`) or from the function that builds the variant. Otherwise TypeScript drops every inferred variant that has all fields of another one, and the full variant vanishes. `src/lib/api.ts` splits the variants with `Extract`/`Exclude` on a field only the richer one has.

### Cron Jobs

`/api/cron/daily-summary`, `/api/cron/cleanup-signups`, `/api/cron/cleanup-accounts` and `/api/cron/send-reminders` are protected by `Authorization: Bearer <CRON_SECRET>`. Triggered externally via server cron or curl. They have no chapter of their own: the mail jobs go through all live chapters with `forEachChapter()` (`src/lib/cron-guard.ts`), `cleanup-signups` through all chapters, archived ones too, `cleanup-accounts` through the accounts. An error in one chapter must not stop the others.

## Tests

`.github/workflows/ci.yml` runs `npm run check` and `npm run e2e` for every push to `main` and every pull request.

Two layers:

- **Vitest** (`src/__tests__/`, `npm test`, runs in the Docker build): unit tests and route handler tests with mocked `auth()` and Prisma — auth protection, role authorization, data sanitization, input validation, team isolation, rate limiting, cron auth. Environment `node` (no jsdom), see `vitest.config.ts`. `src/__tests__/routing/route-links.test.ts` checks that every path in the code (`fetch`, `href`, `router.push`, email links) resolves to a page, API route or file in `public/`.
  Tests are typed like the app code (same lint rules, no `any`), so a field renamed in `schema.prisma` or in a route is a compile error in every test that still uses the old name:
  - Prisma mocks: `const mockPrisma = { action: mockModel("action", "findUnique", "update") } satisfies MockClient` (`src/__tests__/prisma-mock.ts`; `satisfies MockClient` rejects a model key that is not on the client). Call arguments have the real Prisma type (`mock.calls[0][0].where`), mocked results may leave out fields but not invent them. Fixtures: `const ACTION = { … } satisfies MockRow<"action">`: without `satisfies`, a fixture in a variable is not checked for unknown keys, and neither are keys spread in with `...`. A row built from a request body uses `...actionRow(body)` (`src/__tests__/action-row.ts`), never `...body`.
  - Accounts and memberships: `fakePeople()` (`src/__tests__/people.ts`) is an in-memory table that applies filters and changes, so a test looks at what is stored.
  - Requests are `NextRequest` (`createRequest`/`createJsonRequest` in `security/helpers.ts`, or `new NextRequest(…)`), never cast.
  - Responses: `const data = await jsonOf(res)` (`src/__tests__/response.ts`) types the body from the handler.
  - Field names in negative assertions are typed: `expect(data).not.toHaveProperty(field<MockRow<"action">>("contactEmail"))` (`src/__tests__/fields.ts`); a plain string would keep passing after a rename.
- **Isolation** (`src/__tests__/isolation/`, `npm run test:isolation`, part of `npm run check` but not of the Docker build): see "Several Chapters". It creates its own database and removes it. Unit tests use the mocked `prisma` for `currentDb()` too (`src/__tests__/setup.ts`), without the chapter in the filters.
- **Migrations:** `src/__tests__/db/migrations.test.ts` pins the checksum of every applied migration (never edit one, add a new one), requires new migrations to sort after them, and fails on `DROP TABLE/COLUMN/TYPE`, `TRUNCATE` or `DELETE FROM` unless the migration has a line `-- data loss reviewed: <reason>`. `npm run db:check-migrations` fails when `schema.prisma` and the migrations differ. Before a migration that renames or moves data, compare `prisma/fingerprint.sql` (row count and checksum per table) before and after on a copy of the production database.
- **Playwright** (`e2e/`, `npm run e2e`): the main flows in a browser against a production build. While working, run only the affected spec; run the full suite once before committing a change to pages, the login, API routes or dependencies. `e2e/prepare-db.ts` resets the database `<name>_e2e` (from `DATABASE_URL`, refuses any other name), runs the seed and adds the actions from `e2e/fixtures.ts`. The build goes to `.next-e2e` and runs on port 3300 (`E2E_PORT` in `.env`, which every worktree has its own of), so a dev server on 3200 is unaffected. Mail goes to a local sink that refuses it (logged as `FAILED` in `EmailLog`), so tests log in with a token they write to the database (`e2e/login.ts`); only addresses at `MAILBOX_DOMAIN` get their mail, which `e2e/mailbox.ts` reads. Addresses are looked up in `e2e/geocoding-stub.mjs`, never on the real Nominatim. A test fails on any browser console error; expected ones are allowed per test via `allowedErrors`. `E2E_SKIP_BUILD=1` reuses the last build, even if the code or a dependency has changed since: use it only after changes to the tests themselves. The build skips the type check, which `npm run check` does. Only the project `golden-pages` (golden masters and `e2e/widths.spec.ts`) runs tests side by side; everything else runs one test at a time, because the specs share one database and the rate limits. A spec must not depend on the order of the files, so a test that changes a shared fixture restores it. One spec, after the login setup and the golden masters: `npx playwright test --project=flows e2e/expert.spec.ts` (with `--no-deps` without them, only for specs that need no stored login: `public`, `login`, `locale`). The E2E server takes only the database URL from `.env` and blanks everything else, and `prepare-db.ts` replaces the first chapter with Berlin-Mitte (`src/__tests__/chapter-fixtures.ts`), so it runs the same on every machine. `e2e/settings.spec.ts` runs after the flows: it needs an account the golden masters must not count, and switches the running build to the settings of Leipzig and back. The project `chapters` runs last: `chapters.spec.ts` (Berlin-Mitte and Musterstadt side by side, emails, every cron job) and `platform.spec.ts` (a chapter from draft to archive). The seed creates Musterstadt, so all other specs run with a second chapter in the database; a query in a spec that isn't about a certain row needs `chapterId`. Only browsers find `*.localhost`, `page.request` doesn't.

**Golden masters** record what users see, so refactorings that must not change the UI are checked against it:
- `e2e/golden.spec.ts` (Playwright projects `golden-pages` and `golden`, run before the specs that change data; `--project=golden` runs both): the accessibility tree of every page as public visitor, expert and admin, and every download (Excel/Signal exports, statistics export, import template, calendar), stored in `e2e/golden/`, the English ones in `e2e/golden/en/`. Dates, weekdays, calendar weeks and generated IDs are replaced with placeholders (`e2e/golden.ts`); the E2E actions all fall into one calendar week so the statistics don't depend on the weekday. If `golden` fails, the other projects are skipped; `--no-deps` runs them anyway. New page or download → add it to the spec.
- `src/__tests__/golden/` (Vitest): every email template (`emails/*.html`, open in a browser), the Excel import parse result and the text of every validation error (`validation/`), rendered with the configuration blanked (`pinned-env.ts`), because the Docker build runs the tests with production values set.
- After an intended change: `npx playwright test --project=golden -u` or `npx vitest run src/__tests__/golden -u`, then review the diff. Never update them to make a refactoring pass.

## Environment Variables

See `.env.example`. Key variables:
- `DATABASE_URL` — PostgreSQL connection (local: `postgresql://postgres:<pw>@localhost:5432/gruene_aktionen`)
- `NEXTAUTH_SECRET` — JWT signing key (min 32 chars)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` — SMTP credentials (local dev: Mailpit on `localhost:1025`, inbox at `http://localhost:8025`; production does not start without `SMTP_HOST`)
- `NEXTAUTH_URL` — address of the first chapter, only read on the first start
- `ADMIN_EMAIL` — the first admin, only until an admin has a password
- `EMAIL_FROM` — sender address of all chapters
- `CRON_SECRET` — bearer token for cron endpoints
- `LOG_LEVEL` — lowest level in the log (default `info`)
- Nothing about a chapter, the operator or the providers is a variable, see "Settings of the chapter"

<!-- GSD:project-start source:PROJECT.md -->
## Project

**Aktionskoordination – BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte**

A web app for coordinating campaign actions of BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte and signing volunteers up for them. Volunteers (often older members) sign up for actions on a public page; experts manage actions in a protected dashboard; admins manage teams and users. The app processes personal data (name, email, phone, Signal handle) and is subject to the GDPR (DSGVO).

**Core value:** volunteers can sign up for campaign actions simply and safely: reliable, without technical hurdles, privacy-compliant.

### Constraints

- **Tech stack:** keep the existing stack (Next.js, Prisma, NextAuth, Tailwind), no replacement of core dependencies
- **Language:** the UI is German and English, every text exists in both; code, database, comments and developer docs are English (`docs/glossary.md`)
- **GDPR:** every change that touches personal data must stay GDPR-compliant
- **Audience:** UI changes must be understandable for older, less tech-savvy users: no clever tricks, clear labels
- **No double opt-in (deliberate):** signups count immediately, without a confirmation link, because an extra step would be a hurdle for the audience. Accepted risk: strangers can sign up someone else's email address. Mitigated by rate limiting, a honeypot and a uniform response that doesn't reveal existing signups
- **CSP without nonces (deliberate, D-04):** in production the Content Security Policy allows `script-src 'self' 'unsafe-inline'`, because Next.js inserts its own inline scripts. The original reason against nonces, that they force every page to render dynamically, no longer applies: all pages do since the settings are read at runtime. Switching to nonces is an open follow-up. Accepted as long as there is no XSS sink: no `dangerouslySetInnerHTML`/`innerHTML`, no `href`/`src` built from data (exception: links from the settings, which only platform admins change and which must be `http(s)` URLs, see `chapter-schema.ts`), no rendering of stored HTML or Markdown. Whoever introduces one must revisit the decision (nonce CSP via `src/proxy.ts`), because an XSS bug in the dashboard would then have the full export rights of the logged-in person. `src/__tests__/security/csp-header.test.ts` records the current state
<!-- GSD:project-end -->

<!-- GSD:stack-start source:codebase/STACK.md -->
## Technology Stack

## Languages
- TypeScript 6.0.3 - All application code (strict mode enabled, `noEmit: true`, `isolatedModules: true`)
- CSS - Tailwind utility classes compiled via PostCSS
## Runtime
- Node.js >=20.9.0 (requirement from Next.js; local dev uses v25.8.1)
- npm (lockfile version 3)
- Lockfile: `package-lock.json` present and committed
## Frameworks
- Next.js 16.5.3 - Full-stack React framework using App Router
- React 19.3.1 / react-dom 19.3.1 - UI rendering
- NextAuth.js 5.0.0-beta.32 (`next-auth`) - Session management with JWT strategy
- Tailwind CSS 4.2.1 - Utility-first CSS via `@tailwindcss/postcss` plugin
- PostCSS configured in `postcss.config.mjs`
- Prisma 7.10.1 (client + CLI) - Schema-first ORM, client generated on `postinstall` only (not by `migrate dev`). `prisma.config.ts` configures the CLI; clients come from `createPrismaClient()` (`src/lib/prisma-client.ts`, driver `@prisma/adapter-pg`)
- Vitest 5.1.2 - Test runner, `node` environment, no jsdom
- Config: `vitest.config.ts`
- `tsx` 4.23.16 - TypeScript execution for seed scripts (`prisma/seed.ts`)
- ESLint 10 with `eslint-config-next` 16.5.3 (core-web-vitals + TypeScript presets)
- Config: `eslint.config.mjs`
## Key Dependencies
- `zod` 4.6.7 - Runtime validation and schema definition for all model inputs (`src/lib/validators.ts`)
- `bcryptjs` 3.0.3 - Password hashing for credential authentication
- `date-fns` 4.1.0 - Date formatting utilities
- `exceljs` 4.4.0 - Excel import (parsing uploaded .xlsx files) and export (generating .xlsx reports)
- `nodemailer` 10.6.11 - SMTP email delivery for registration confirmations, changes, reminders, and daily summaries
- `leaflet` 1.9.4 + `react-leaflet` 5.0.0 - Interactive map rendering for action locations
## TypeScript Configuration
- `strict: true` — full strict mode
- `target: ES2017`
- `moduleResolution: bundler`
- `paths: { "@/*": ["./src/*"] }` — `@/` maps to `src/`
- `incremental: true`
## Next.js Configuration
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
## Development Environment
- Project name: `gruene-aktionen`
- Webserver: nginx-fpm
- PHP version: 8.4 (container base; not used by the app)
- PostgreSQL 16
- Next.js dev server exposed on container port 3000 → https port 3001
- App URL: `https://gruene-aktionen.ddev.site:3001`
- `post-start` hooks: `npm install`, `npx prisma generate`
## Configuration
- `DATABASE_URL` — PostgreSQL connection string
- `NEXTAUTH_SECRET` — JWT signing secret (min 32 chars required)
- SMTP credentials: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`
- `EMAIL_FROM`, `EMAIL_FROM_NAME` — sender identity
- `CRON_SECRET` — bearer token protecting cron endpoints
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

## Language
- UI text exists in German and English: page content, labels, form errors, emails, Excel headers. It goes into both `messages/*.json`; pages read it with `useTranslations()` or `getTranslations()`, API routes with `translator(locale)`. Exceptions: the legal pages, the consent texts and the built-in hero texts
- Everything else is English, with the terms from `docs/glossary.md` (`action`, `signup`, `district`, `contact`, `unsubscribe`, `cancellation`, …). New code never adds German names
- API error messages are English too: an error response is `{ error: "<English message>", code: "actionNotFound" }`, a validation error adds `issues: [{ field, rule, limit }]` (`src/lib/api-errors.ts`). Pages never show `error` (`ErrorBody` leaves it out): they show `apiErrorText(data, t("<fallback>"))` from `useErrorText()` (`src/lib/error-text.ts`), which has a text in `messages/*.json` for every code and rule; a new code without one is a compile error
- Comments quote German UI text in double quotes (`// shows "Speichern"`): the naming test ignores quoted text
- Prisma schema and API response fields: `contactName`, `contactEmail`, `contactPhone`, `createdById`
- Enum values are English uppercase strings: `ACTIVE`, `CANCELLED`, `CHANGED`; the UI and the Excel export show labels in the language of the reader
## Naming Patterns
- React page files: `page.tsx` (Next.js convention)
- Route handler files: `route.ts`
- Layout files: `layout.tsx`
- Component files: PascalCase, descriptive English names — `FilterBar.tsx`, `SelectionBar.tsx`
- UI primitive files: PascalCase English — `Button.tsx`, `Input.tsx`, `Card.tsx`, `Badge.tsx`, `Dialog.tsx`, `Select.tsx`
- Lib modules: lowercase kebab-free single word — `auth.ts`, `db.ts`, `email.ts`, `excel.ts`, `geocoding.ts`, `validators.ts`
- Template file: `email-templates.ts` (hyphenated exception)
- React components: PascalCase — `DashboardPage`, `FilterBar`
- Event handlers: `handle` prefix — `handleSubmit`, `handleCancel`, `handleTouchStart`
- Form update helpers: `updateForm`
- Lib functions: camelCase verbs — `sendEmail`, `geocodeAddress`, `mockAuth`, `createRequest`
- Email template functions: camelCase with an `Email` suffix
- camelCase throughout
- Boolean states follow `is`/`has` pattern: `isAdmin`, `isExpanded`, `loading`, `saving`
- Unused destructured variables: discarded with `_` — `const { password: _, ...user } = result`
- `interface` for component props and plain data shapes — `ButtonProps`, `SendEmailParams`
- Named type aliases for union types — `ButtonVariant`, `ButtonSize`
- `z.infer<typeof schema>` for Zod-derived types — `UserInput`
- Interfaces are defined inline in the file where they are first used — except API responses: pages never declare their own interface for what a route returns, see "API response types"
## TypeScript Usage
- `@/*` maps to `src/*` — used throughout: `import { auth } from "@/lib/auth"`, `import Button from "@/components/ui/Button"`
- No `any`, tests included: type-aware ESLint (`no-unsafe-*`) rejects any `any` that flows into typed code. Request bodies are `unknown` until Zod parses them (`const body: unknown = await req.json()`), Prisma filters are `Prisma.ActionWhereInput` etc., external JSON (Nominatim) gets an interface for the fields that are read
- Tests use typed mocks instead of casts, see "Tests"
- `token.sub!` — non-null assertion used once in NextAuth JWT callback
## Import Organization
## Component Patterns
- All interactive components and pages are marked `"use client"` at the top
- Server-only modules (`lib/auth.ts`, `lib/db.ts`, `lib/email.ts`) have no directive
- Layout files that use client hooks (`useSession`, `usePathname`, `useState`) are marked `"use client"`
- Single `form` state object per form, updated with a generic `updateForm` helper
- Separate error state variables for each distinct error type: `error`, `contactError`, `signalError`
- `const [loading, setLoading] = useState(true)` — page-level loading
- `const [saving, setSaving] = useState(false)` — submit-specific loading
- Render guard: `if (loading) return <div>Lade...</div>`
- Client-side `useEffect` + `fetch` — no React Query or SWR
- Read every response with `readJson<T>(res)` and a type from `src/lib/api.ts`, never `res.json()` (enforced by ESLint in pages and components); error bodies with `readJson<ErrorBody>(res)`, shown with `apiErrorText(data, "…")` from `useErrorText()`
- Multiple parallel fetches: `Promise.all([fetch(...).then((r) => readJson<A>(r)), …])`
## Styling & Theming
All UI must work in every theme. See `docs/design/theming.md` for the token table and component class patterns.
- **Never hard-code theme-specific styling:** no hex colors, `border-black`, `border-2`, `uppercase`/`tracking-wide`, `rounded-<size>` or arbitrary `shadow-[…]` in components.
- **Use semantic tokens by role:**
  - Colors: `primary`, `primary-hover`, `chrome` (header/footer), `accent` (highlight on chrome), `cta`/`cta-ink`, `bar`/`bar-ink`, `ink`, `line` (containers), `line-strong` (form controls, clickable chips), `focus`, `canvas`, `muted`, `warning`, `danger`, `info`, `success`, `highlight`/`highlight-ink`
  - Borders: `border-ui`, `border-{t,b,l,r}-ui`, `border-{t,b}-ui-thick`, `border-badge`, `divide-y-ui`
  - Radius: `rounded-card` (cards, panels, dialogs, tables), `rounded-control` (inputs, selects), `rounded-button` (buttons, nav items), `rounded-badge`, `rounded-chip` (filter chips and other choices, which must not look like buttons)
  - Elevation: `shadow-ui-sm|ui|ui-lg|ui-xl`, `shadow-ui-brand*`, `shadow-ui-selected`, `shadow-ui-up`; hover pattern `shadow-ui hover:shadow-ui-sm hover:press-sm active:shadow-none active:press`
  - Labels/buttons/badges: `case-ui tracking-ui`; headings: `font-headline`
- **What a person chose is `accent`, what does something is `primary`:** choices get their look from `src/components/ui/choiceStyles.ts`, never a `primary` fill.
- **Every bordered surface needs a radius token.** It is `0` in brutalist, so a missing one is only visible in other themes.
- **Use `src/components/ui/`, never build its elements by hand** (enforced by `src/__tests__/layout/component-library.test.ts`). The table in `docs/design/theming.md` says which component is for what; the showcase (`/manage/platform/showcase`) shows them all, and a new one needs an example there (Button, ButtonLink, Card, Checkbox, Notice, EmptyState, Table, Dialog, …, Toaster/`toast` for results of list actions and saved forms; `FormError` for the error of a form, inline above its submit button; `FieldError` for one field, below it: Input, Select and Textarea show it by themselves, also for `required`, `minLength` etc. instead of the browser's bubble; any other field with such an attribute uses `useFieldError`), `BrandLogo` (renders nothing when the theme uses a wordmark; pair the org name with `wordmarkClass`) and `CampaignHero` (via `PublicHeader`).
- **Internal pages fit every width:** the title row is always `PageHeader` (enforced by `src/__tests__/layout/manage-page-header.test.ts`); rows of buttons use `flex-wrap`; no page sets its own `max-w-…`, forms put short fields next to each other in a grid instead (same test); tables get a card layout for narrow widths. `e2e/widths.spec.ts` checks every internal page at 320, 900 and 1280px — add new pages to its list.
- **Contrast:** light accents (`accent`, `warning`, `highlight`, `cta` in emerald) are fills or text on dark surfaces, never text on white.
- **New visual values** go into every theme block in `globals.css` (a missing `--t-*` silently falls back to brutalist); email colors go into `theme.email` in `src/lib/theme.ts`.
- **Verify UI changes in both themes**: switch "Design" under "Kreisverbände" → "Verwalten" (needs a platform admin, see "Development Commands").
- **Fonts are self-hosted** in `public/fonts/` (DSGVO: no font CDNs).
## API Route Patterns
## Validation
- One schema per entity: `loginLinkSchema`, `userSchema`, `teamSchema`, `actionSchema`, `signupSchema`, `excelRowSchema`
- The message of every check is a validation rule, not text: `.min(2, rule("tooShort"))`. The route turns the issues into `{ field, rule, limit }` (`toIssues`), the page into text (`issueText`); a new wording goes into the section `validation` of `messages/*.json`, checked by the golden master `src/__tests__/golden/validation-messages.test.ts`
- Inferred TypeScript types exported alongside schemas: `type ActionInput = z.infer<typeof actionSchema>`
- Complex cross-field validation using `.refine()`: phone or signalName must be present
## Error Handling
- Wrap Prisma/validation calls in `try/catch`
- `error instanceof ZodError` → `return validationError(error)` (400), otherwise `apiError("serverError", 500)`
- Do not re-throw — always return a response: errors with `apiError(code, status)`
- Never swallow an unexpected error: `logServerError(route, error, { chapterId })`
- `sendEmail` catches all errors internally, logs to `EmailLog` with `FAILED:` prefix, returns `false`
- Callers do not need to catch email errors
- `setError(...)` on failed API calls, displayed inline
- No global error boundaries observed
## Prisma Client
## Comments
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

## Pattern Overview
- Single Next.js 16 app serving both UI (React Server/Client Components) and backend (API Route Handlers)
- No separate backend process — all server logic lives in `src/app/api/` route handlers
- Role-based access control enforced at the API layer, not the middleware layer (middleware only handles route redirects)
- All database access goes through a shared Prisma singleton (`src/lib/db.ts`)
- Frontend pages use client-side fetch to call internal API routes — there are no Server Actions in use
## Layers
- Purpose: Unauthenticated volunteer-facing pages
- Location: `src/app/[locale]/(public)/`
- Contains: Action listing, registration form, privacy policy, imprint
- Depends on: `src/app/api/actions`, `src/app/api/signups`, `src/app/api/districts`
- Used by: End-users (volunteers)
- Purpose: Expert (campaign team) action management
- Location: `src/app/[locale]/manage/actions/`
- Contains: Action list, create/edit forms, registrant view
- Depends on: All `/api/actions`, `/api/signups/export`, `/api/actions/import`, `/api/me/teams`, `/api/districts` endpoints
- Used by: Users with EXPERT or ADMIN role
- Purpose: Full platform administration
- Location: `src/app/[locale]/manage/` (statistics, users, teams, districts)
- Contains: Statistics, team CRUD, user CRUD, district settings
- Depends on: `/api/users`, `/api/teams`, `/api/districts`, `/api/statistics` plus the action endpoints
- Used by: Users with ADMIN role only
- Purpose: All server-side logic, data access, business rules
- Location: `src/app/api/`
- Contains: Route handlers organized by resource (`actions`, `signups`, `statistics`, `me`, `districts`, `teams`, `admin/*`, `cron/*`)
- Depends on: `src/lib/` modules (db, auth, email, excel, validators, geocoding)
- Used by: UI layers via `fetch()`
- Purpose: Shared utilities and integrations
- Location: `src/lib/`
- Contains: Auth config, Prisma client, email sending, email templates, Excel parsing/generation, geocoding, Zod validators
- Depends on: External services (SMTP, Nominatim), Prisma, NextAuth
- Used by: API layer exclusively
- Purpose: Reusable UI components
- Location: `src/components/`
- Contains: Domain components (`ActionCard`, `ActionMap`, `SignupForm`, `ExcelUpload`, `FilterBar`, `SelectionBar`) and primitives in `src/components/ui/`
- Depends on: Nothing from `src/lib/` directly — all data comes via props or internal fetch
- Used by: Page components in all three UI layers
## Data Flow
- No global client-side state store (no Redux, Zustand, etc.)
- Session state managed by NextAuth `SessionProvider` in `src/app/providers.tsx`; consumed via `useSession()` in client components
- Page-level state is local React state (`useState`)
- Data fetching is imperative `fetch()` in `useEffect` hooks, not React Query or SWR
## Key Abstractions
- Purpose: Restrict EXPERTs to only their team's data
- Implementation: `session.user.teamIds` (array of team IDs in the chapter of the session) embedded in JWT at login (`src/lib/auth.ts`)
- Enforcement: list/export queries use `manageableActionWhere()` and single-action handlers use `hasActionAccess()` from `src/lib/action-teams.ts` (admins: all; experts: member of any assigned team, or creator; any other role: none, not even as creator). Experts may assign any team; when editing someone else's Aktion they must keep one of their own teams (`keepsOwnTeam()`) and may only remove their own teams (`removesForeignTeam()`; only the creator or an ADMIN removes others). Without access, `GET /api/actions/[id]` returns the public shape (no contact email/phone, no `createdById`), also to logged-in experts
- Examples: `src/app/api/actions/route.ts`, `src/app/api/actions/[id]/route.ts`, `src/app/api/signups/export/route.ts`
- Purpose: Single source of truth for all input shapes
- Location: `src/lib/validators.ts`
- Schemas: `loginLinkSchema`, `userSchema`, `teamSchema`, `actionSchema`, `signupSchema`, `excelRowSchema`
- Pattern: Every API POST/PUT parses body with `schema.parse(body)` and catches `ZodError` → `validationError()` (400)
- Purpose: Notify volunteers of registration and changes; notify contact persons of daily summaries
- Sending: `src/lib/email.ts` (`sendEmail()`) wraps nodemailer, always writes to `EmailLog` regardless of success/failure
- Templates: `src/lib/email-templates.ts` — named export functions per type (`signupConfirmationEmail`, `changeEmail`, `cancellationEmail`, `reactivationEmail`, `reminderEmail`, `dailySummaryEmail`)
- Purpose: Retain historical participation counts when the cleanup cron deletes `Signup` records
- Note: `ActionStatistic.actionId` is `onDelete: Cascade`, so an admin hard-delete of an `Action` removes its statistic record too (hard delete is for test data, duplicates and mistakes; real cancellations use CANCELLED)
## Entry Points
- Location: `src/app/[locale]/(public)/page.tsx`
- Triggers: Any unauthenticated browser request to `/`
- Responsibilities: Renders filterable action list and registration form
- Location: `src/app/api/auth/[...nextauth]/route.ts`
- Triggers: All `/api/auth/*` requests (login, session, signout)
- Responsibilities: Delegates to NextAuth config in `src/lib/auth.ts`
- Location: `src/app/[locale]/layout.tsx`
- Responsibilities: Wraps entire app in `SessionProvider` via `src/app/providers.tsx`
## Error Handling
- 401 returned when `auth()` returns null (no session) — used consistently across all protected routes
- 403 returned when session exists but role/team check fails
- 400 returned on `ZodError` with `{ error, code: "validation", issues }`
- 404 returned when Prisma `findUnique` returns null
- 500 returned as catch-all for unexpected errors (`code: "serverError"`)
- Email send failures are silently logged to `EmailLog` (return value not checked at call sites — fire-and-forget pattern)
## Cross-Cutting Concerns
<!-- GSD:architecture-end -->

## Fork Notes

This repository is a fork of `maassfm/gruene_wk_aktionstool` (remote `upstream`, push disabled). Where the generated sections above mention DDEV, Node v25 or `https://gruene-aktionen.ddev.site:3001`, the native setup under "Development Commands" applies instead. Production runs as a Docker container on Coolify (`Dockerfile`, deployed from the `production` branch), not via systemd/Nginx as described in `docs/DEPLOYMENT.md` — see `docs/deployment/coolify-deployment.md`. New production databases are set up by the first start, never with the seed.

- **Commit messages:** Conventional Commits in English (`feat:`, `fix:`, `docs:`, `chore:`, `build:`, `test:`, `refactor:` …), imperative subject, body explains why.
- **Worktrees:** for larger work, or when the main copy is busy, use the skill `worktree`: its own branch, database, dev server and E2E port.
- **Workflow:** trunk-based on `main`, no PRs. Pull upstream changes with `git fetch upstream && git merge upstream/main` (merge, never rebase).
- **Upstream candidates:** keep general fixes (bugs, tests, features useful to other chapters) in separate commits from fork-specific changes, so they can be cherry-picked onto a branch from `upstream/main` for a PR.
- **Keep the diff small:** configure the chapter under "Kreisverbände", never by changing code. Avoid repo-wide reformatting.
- **Tests gate the Docker build:** `npm test` runs inside the image build, so a failing test blocks every deployment.
- **No build-time variables:** the `Dockerfile` has no `ARG`, the environment counts when the container starts. Don't add one: the same image must run for every chapter.
