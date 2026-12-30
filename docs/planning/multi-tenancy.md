# Plan: several chapters in one app

Status: all stages (A to D) are built, the last ones on 2026-12-30, and tested with an invented second chapter. What is left before a real one
joins is [organizational](#before-a-second-chapter-joins).

## Decisions

- One app, one database, one deployment for all chapters. Every tenant table gets a `chapterId`.
- Each chapter has **its own domain**, and the hostname decides which chapter a request belongs to.
  Subdomains of a shared platform domain can be added later without code changes.
- The Bundesverband is meant to be the default operator later. **For now, the Leipzig chapter is
  the operator**; the maintainer runs the app on its behalf. Platform defaults apply to all chapters; a chapter can override some.
- Default email sender for now: `aktionen@gruene-leipzig.de`, the one the Leipzig chapter uses.
- Names: `Chapter` in code ("Kreisverband" in the UI), `Membership` for a person's role in a chapter,
  "Plattform-Admin" for the super-admin. Not "account": that is the user's own account already.
- Built for a handful of chapters. What is left out on purpose is listed under
  [Left out for now](#left-out-for-now).

## When to build what

There is one real chapter today, and nobody knows how many will follow. The stages were:

| Stage | Content | When |
|---|---|---|
| A | Settings at runtime (fail-closed authorization is done) | Done: see [configuration.md](../configuration.md); the [translation](../implementation/languages.md) builds on it |
| B | UUIDs, `chapterId`, scoped database access | Done, see [Database](#database) |
| C | Hostnames, memberships, switcher, emails and cron per chapter | Done, see [Domains](#domains), [Users and roles](#users-and-roles) and [Emails and cron jobs](#emails-and-cron-jobs) |
| D | Platform area to manage chapters | Done, see [Platform area](#platform-area) |

A chapter that wants to run the app itself gets its own instance: the same image with other settings.

## Settings

Stage A built this. A missing value no longer falls back to Berlin-Mitte.

| Group | Settings | Where |
|---|---|---|
| Required per chapter, never inherited | Names, legal name, responsible body, address, contact email, website, imprint URL, supervisory authority, city (which also decides what the map shows), sender display name, contact email as Reply-To | `Chapter` |
| Platform default, can be overridden | Data protection officer, theme, default language, team names in emails, district type, whether districts show numbers, privacy policy date | Default in the environment, override in `Chapter` (empty = default) |
| Per chapter, optional | Domains that may embed the form | `Chapter` |
| Platform only | Operator, mail server and sender address, hosting provider, map tile server, secrets, database, cron secret | Environment |

- The hosting provider can't be overridden, because all chapters share the server.
- Settings, addresses and districts of a chapter are on one page; its status is changed in the list.
- A chapter can only go live when every required setting is filled in.
- The data protection officer may only be inherited if that person has agreed to act for the chapter.
- The root layout passes the settings to a React context (`ChapterProvider`). Functions such as those
  in `district-label.ts`, `excel.ts` and `email-templates.ts` get them as a parameter.
- The operator (`OPERATOR_NAME`, `OPERATOR_ADDRESS`) is only required once a second chapter goes live.
- The settings must work for several languages, because the app is [translated](../implementation/languages.md):
  - **District type** instead of free-text labels: `ELECTORAL_DISTRICT` ("Wahlkreis") or `CITY_DISTRICT`
    ("Stadtbezirk"). Free text can't be translated or put into correct grammar. The words belong to
    the type, in the message files. Another term needs a new type.
  - **The texts of a campaign** belong to its theme, with one version per language and German where a translation is
    missing. With a field per language and chapter, every new chapter and language would mean writing them again.
  - **Default language** is `de` unless the chapter changes it.
  - **The privacy policy date** is stored as a date, not as German text.
- The CSP is set in `src/proxy.ts`, since the one for `/embed` differs per chapter.
- For now only platform admins (`User.platformAdmin`) may see and change the settings. Later, KV admins edit harmless settings
  (contact, city, districts). Domain, legal texts and embed domains are for platform admins.

## Operator

Each chapter stays the controller of its data, the operator is its processor. The operator's name
and address are a platform setting shown on the privacy page. If the operator and the chapter are the
same organization, as today, the page leaves that section out: the app compares the name with the legal name of the chapter.

- **For now the operator is the Leipzig chapter**, so the setting names it, not the maintainer or the
  Bundesverband. Leipzig's own privacy page needs no operator section; those of other chapters name
  Leipzig as their processor.
- Every other chapter needs a data processing agreement with the operator before it goes live. For
  now, that means with the Leipzig chapter.
- When the Bundesverband takes over: new agreements, a changed setting, updated privacy pages. The
  software stays the same.
- An override changes what is displayed or used, not who runs the server. A chapter that wants to
  operate the app itself runs its own instance from the same image.
- Signups reveal political opinions (Art. 9 GDPR). Ask the data protection officer whether an impact
  assessment is needed before the second chapter joins.

## Domains

With hundreds of chapters, wildcard subdomains would be the better choice: own domains mean a DNS record, a
certificate and possible support cases for each. For a handful, adding each by hand is fine.

Table `ChapterDomain`: hostname (unique), chapter, primary yes/no. Emails always use the primary
domain, others redirect to it. If the Bundesverband later delegates a subzone, each chapter gets
another row, and old domains stay so that links in emails that were already sent keep working.

Steps for a new domain:

1. The chapter points its DNS record to the server.
2. Add the domain in Coolify and redeploy; the certificate is issued automatically.
3. Check that the request size limit still applies. Coolify regenerates its labels when domains
   change, and the limit must cover the new domain too.
4. Add the hostname to the chapter.

In the code:

- `src/proxy.ts` runs for all pages. An unknown host gets a 404. Exceptions are `/api/health` and
  `/api/cron/*`, which are called via localhost. Only the `Host` header counts; the proxy overwrites
  `X-Forwarded-Host` before Auth.js reads it.
- `NEXTAUTH_URL` is only read on the first start, as the address of the first chapter, and hidden from Auth.js,
  which would replace the host of every request with it. Email links, calendar entries and the origin check use
  the chapter's domain.
- For development, `leipzig.localhost:3200` and similar names work without DNS.

## Users and roles

```prisma
model Membership {
  userId    String
  chapterId String
  role      Role    // ADMIN | EXPERT | VOLUNTEER
  active    Boolean @default(true)
  // Typed by the admin who invited an existing account; until the person logs in there
  invitedFirstName String?
  invitedLastName  String?

  @@id([chapterId, userId])
}
```

`User` keeps email, name, password, `sessionVersion` and `platformAdmin` (built in stage A; it only counts
while the person is an active admin of at least one chapter). `role` and `active` are in
the membership. Consent, last activity and the deletion notices stay on `User` (decided 2026-12-28): there is one
account, and one consent to having it. Who its controller is, the chapters, the operator or later the Bundesverband, is
a question for the data protection officer; the consent text and the privacy page have to match the answer. `UserTeam` belongs to the membership, so removing one also removes its teams. How it all works for the person: [login.md](../implementation/login.md#several-chapters).

- **The session belongs to one chapter.** All domains share one signing secret, so a cookie copied to
  another domain would otherwise be valid there. The chapter in the session must match the host.
- **Switching:** the header always shows the current chapter. People with several get a menu in the internal area
  that opens the other domain. Browsers don't share cookies between domains, so they log in there once as well.
- **Creator access:** creating an action only grants access while the membership is active.
- **Invite instead of create:** if the address already has an account, only the membership is added and
  the person is notified. The admin gets the same answer either way.
- **Remove instead of delete:** this ends the membership. The account is deleted or anonymized with the
  last one.
- **Name and email:** a KV admin can change them only for people who belong to no other chapter
  and are not platform admins. Otherwise an admin in one chapter could take over accounts in another.
  For everyone else, a platform admin does it; the address of a platform admin is changed on the server.
- **Joining:** whoever has an account elsewhere can add a membership as a volunteer with a login link of the chapter
  and the consent.
- **A link alone** never opens an account that is staff in any chapter, not even where it is only a volunteer.
- **Platform admins are admins of every chapter** (decided 2026-12-30). The right belongs to the account, needs no
  membership and is changed only on the server; the others get an email. Chapters list them but can't change them. Like everyone with several chapters, they switch between them under "Meine Kreisverbände". They help out and invite the first admins of a new chapter. They can therefore
  see its volunteer data: the privacy policy says so, and the data processing agreement has to cover it. The pages for
  managing chapters themselves show nothing about volunteers.

## Database

Stage B built this section.

**All IDs are UUIDs.** The migration calculates each one from the old ID (`src/lib/ids.ts` has the same formula), so
shared links, calendar links in emails and embedded forms with an old ID are redirected without asking the database.
Actions also keep the old ID in `legacyId`, which is the UID of calendar entries that people have already saved.
Sessions and trusted browsers end once. An ID that is no UUID matches nothing.

`chapterId` is on `Team`, `District`, `Action`, `Signup`, `EmailLog`, `ActionStatistic` and the
join tables. `District.number` is unique per chapter. Three safeguards against mixing chapters:

1. **Scoped client:** `chapterDb(chapterId)` adds the chapter to every query and every new row. A lint
   rule forbids the raw `prisma` client outside a list of files (accounts, logins, settings, cleanup jobs).
   The client also refuses `connect` and relations that lead through an account.
2. **Composite foreign keys**, for example `(chapterId, districtId)`. The database refuses an action
   that points to another chapter's district or team, so included relations stay in the chapter too.
3. **Isolation test:** calls every route with IDs from a second chapter. A route missing from the list
   fails the test.

Row-Level Security would be a fourth safeguard. It is postponed because it needs a separate
database role and a transaction around every query. The columns are laid out so that it can be added
later without changing the data.

Migration: it creates the first chapter with a fixed ID (`FIRST_CHAPTER_ID`) and assigns all existing rows to it.
If there were no settings yet, the chapter is an empty `DRAFT`, and the app fills it from the
environment variables on the first start. The district label "Wahlkreis" (or none) and
"Stadtbezirk" become the matching type; with any other label the start stops with a clear message
instead of guessing. The same goes for dates it can't read.
`npm run db:rehearse-migrations` tests the migration with invented data in production's state;
`prisma/fingerprint-uuids.sql` compares the data before and after on a copy of the production database.

## Emails and cron jobs

- All chapters send from `aktionen@gruene-leipzig.de` (`EMAIL_FROM`, provider Verdigado).
  - The display name is the chapter's own, never inherited. Otherwise another chapter's mail would
    say "BÜNDNIS 90/DIE GRÜNEN Leipzig".
  - Reply-To is the chapter's contact address. Bounces still end up in the Leipzig mailbox.
  - The data processing agreements and privacy pages of the other chapters must cover this mailbox.
  - All these mails share one provider limit and one sender reputation. A neutral address replaces it
    once there is a shared domain; only the environment changes.
- An own sender address or mail server per chapter was built and removed again (2026-12-30): nobody needs it yet, and
  each one means access data, DNS records and another provider in the privacy policy.
- The mail jobs loop over all live chapters (`forEachChapter()` in `src/lib/cron-guard.ts`). An error in one doesn't
  stop the others; the job then answers 500 and names the chapter.
- One person in two chapters gets a reminder and a summary from each. "Already sent" counts per chapter.
- The cleanup of signups includes archived chapters. The cleanup of accounts works on accounts, not chapters.
- Reminders wait 25 to 45 seconds between mails, which is about 100 per hour for all chapters
  together: they take turns. **Open:** the limit of the provider (Verdigado) per
  hour. If it allows more, the delay can be shorter; it matters from about 300 reminders in an evening.

## Platform area

`/manage/platform`, a page of the internal area that only platform admins see and that the API checks as well. No host of its
own (decided 2026-12-28): it is there at the address of every chapter. The chapter whose address is used can't be archived.
The user list of every chapter shows the platform admins, read-only.

| Operation | Behavior |
|---|---|
| Create | Names and address, then settings and districts; status `DRAFT`, its address answers 404 |
| Read | List with status, domains and missing settings; no volunteer data |
| Update | All settings, domains and districts, in one form. Going live needs all required settings, a primary domain, a district and, with several live chapters, the operator. Then the platform admin switches to it and invites its first admins |
| Archive | Only without coming actions. No new signups or logins; unsubscribe links and data cleanup keep working, other pages say that the site is closed. Can be opened again |
| Delete | By script (`npm run db:delete-chapter`), only for archived chapters and drafts, never the first chapter, and after a backup |

There is no slug: the address identifies a chapter, and an ID where that isn't enough. Adding a domain step by step:
[coolify-deployment.md](../deployment/coolify-deployment.md#adding-a-chapter-or-an-address).

## Left out for now

| Left out | Add it when |
|---|---|
| Sender address or mail server per chapter | A chapter insists on its own sender, or the shared limit is too low |
| Row-Level Security | The Bundesverband takes over, or at about 5 chapters |
| One login for all domains (single-use handover link) | People in several chapters find the second login annoying |
| Job queue for emails | Reminders no longer finish in the evening |
| Automatic domains and certificates | Adding them by hand becomes a burden, or a subzone is delegated |
| Export or restore of a single chapter | A chapter asks to leave, at the latest before the Bundesverband takes over |
| Encryption keys per chapter, separate servers, edge protection | The Bundesverband takes over, or many chapters join |

## Effect on the other plans

- Volunteer accounts (built, see [login.md](../implementation/login.md)): their step 1 (fail-closed
  authorization) was part of stage A and is done. "An email link alone must never open a staff account" has to
  mean staff in **any** chapter. "Meine Anmeldungen" shows the current chapter's signups.
- Staff login (built, see [login.md](../implementation/login.md)): password resets by admins follow the rule above. Login
  links and trusted-browser cookies are bound to the chapter's domain.
- Translation (built, see [languages.md](../implementation/languages.md)): uses the settings of stage A (default language, district type). The chapter comes from the hostname, so the language prefix in the path stays
  free. With stage B, `Signup.locale` and all lookups by email
  address must stay within the chapter.

## Order of work

1. Stage A (done): the table `Chapter` with its settings, settings at runtime, fallbacks removed, a page to
   change them for platform admins, fail-closed authorization (`8a442f0`). The
   [translation](../implementation/languages.md) followed.
2. Stage B (done): UUIDs, `chapterId` with composite keys, scoped client, lint rule, isolation test.
3. Stage C (done): hostnames and `ChapterDomain`, memberships and invitations, switcher, emails and cron.
4. Stage D (done): platform area, operator.
5. A second, invented chapter in the seed and E2E tests (done: `prisma/demo-chapter.ts`, `e2e/chapters.spec.ts`,
   `e2e/platform.spec.ts`), then a trial run on a server before a real one joins.

## Before a second chapter joins

- [ ] The Leipzig chapter agrees to operate the app for other chapters and to let them send from its
      address. The maintainer obtains this.
- [ ] The data protection officer has checked the setup and whether an impact assessment is needed.
- [ ] The new chapter has signed a data processing agreement with the Leipzig chapter.
- [x] Stages B, C and D are finished, and the tests with an invented chapter pass.
- [ ] A trial run on a server went well: a second domain with its certificate and the request size limit, real emails.
