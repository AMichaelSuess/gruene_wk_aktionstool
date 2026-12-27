# Plan: volunteer accounts and "Meine Anmeldungen"

Status: implemented 2026-12-27, all six parts of "Order of work". Open: the DPO check (see "Follow-ups") and the
statistics (see "Later").
Builds on [staff-login-2fa.md](staff-login-2fa.md).

## Decisions

- Volunteers are regular users: a row in `users` with the new role `VOLUNTEER`.
- They use the same login as everyone else, but the email link is enough: no password.
- They see "Meine Anmeldungen", "Mein Konto" and "Abmelden". Everything else is closed to them.
- "Meine Anmeldungen" is also available to experts and admins.
- Logged-in people get a prefilled signup form.
- Signing up without an account stays possible. An account is an offer, never a requirement.
- Inactive accounts are never deleted without warning: first an email with the option to keep the
  account for another 12 months, then deletion if there is no response.
- The privacy text is written to the best of our knowledge; the data protection officer (DPO) checks
  it later. This doesn't block the launch.

## Step 1: make authorization fail closed

Implemented 2026-12-27; differences from the plan are listed at the end of this step.

**This must be finished before the role exists.** Before this step, "logged in" meant "expert or admin", and many
checks had the form "if `EXPERT`, restrict to own teams". A third role would have skipped the restriction
and been treated like an admin:

| Route | What a volunteer could do without this step |
|---|---|
| `GET /api/signups/export` | **Export the data of all volunteers** |
| `GET /api/actions`, `GET /api/actions/export` | Read all actions with the contacts' email and phone |
| `PATCH /api/actions` | Change the category of any action |
| `POST /api/actions`, `POST /api/actions/import` | Create actions |
| `GET /api/users` | Read names and email addresses of all admins |
| `GET /api/statistics`, `GET /api/teams` | Read internal figures and team names |

With today's two roles this is not a vulnerability.

Changes:

- `src/lib/require-role.ts` (new): `requireUser()`, `requireStaff()`, `requireAdmin()`. Every
  protected route uses one of them instead of calling `auth()` directly.
- `expertActionWhere()` becomes a function that decides by role: admin sees all, expert own teams,
  **anyone else nothing**. `hasActionAccess()` works the same way. Today both also grant access to
  the creator of an action, so a former expert turned volunteer would keep access.
- The role is a union type instead of `string`, so a forgotten role is a compile error.
- `src/proxy.ts`: volunteers may open only an allowlist of pages (`/manage/my-signups`,
  `/manage/account`). A new page is closed to them by default. The proxy is only for navigation; the
  APIs protect the data.
- `GET /api/actions` gives volunteers the public view.
- A test lists every handler under `src/app/api/` with its access level (public, user, staff, admin,
  cron) and calls it as each role. **A route missing from the list fails the test.**

This step changes nothing visible and can be deployed on its own.

As built:

- Role checks without a session are in `src/lib/roles.ts`, because the proxy and pages need them too.
  Public routes with more data for staff use a fourth function, `staffSession()`.
- `expertActionWhere()` is now called `manageableActionWhere()`.
- `requireStaff()` answers 403 to other roles. `requireAdmin()` keeps the 401 that experts got before.
- `GET /api/me/teams` is for staff only: it fills the team selection of the action form.
- `GET /api/actions/import-template` had no login check and is now for staff only.
- `PUT /api/users/[id]` only stopped admins from making themselves an expert. It now stops any change
  away from admin, so an admin can't make themselves a volunteer either.

## Step 2: volunteer login

### Flow

The login from the staff plan stays as it is: enter the address, open the link. Nobody needs to know
their role. The confirm page then shows one of three things:

| Address belongs to | Confirm page |
|---|---|
| Expert or admin | Password field |
| Volunteer | Button "Jetzt anmelden" |
| Nobody yet | "Für diese Adresse gibt es noch kein Konto", with an explanation, consent and the button "Konto anlegen" |

- From now on, unknown addresses get an email too. The answer on `/login` becomes "Wir haben dir eine
  E-Mail geschickt". Inactive accounts still get none, without the page saying so.
- **The account is created only with "Konto anlegen"**, not when signing up for an action. Nobody can
  create accounts for other people's addresses, and nobody gets an account without asking.
- The page for unknown addresses also helps staff who used the wrong address: "Bist du Expert*in oder
  Admin? Dann nutze bitte die Adresse, die bei uns hinterlegt ist." Without this, they would
  create a volunteer account by accident and wonder where their actions are.
- Sessions last 7 days, like those of staff. Volunteers don't get the trusted-browser option: without
  a password, the cookie alone would log them in.

### Rules

- An email link alone must **never** open a staff account. The server reads the role from the database
  when the token is redeemed.
- **Promoting a volunteer** to expert or admin requires a link to choose a password (`sendPasswordLink`) and raises
  `sessionVersion`. Otherwise a session opened by link alone would become a staff session within
  5 minutes.
- **Demoting to volunteer** removes password and teams and raises `sessionVersion`.
- A staff account without a password can't log in at all, instead of falling back to the link.

### As built

Implemented 2026-12-27, together with "Konto löschen", the user administration and the statistics count. How it works
now: [login.md](../implementation/login.md). What the plan left open, or what is different:

- **Name:** "Konto anlegen" asks for one field, "Vor- und Nachname". Part 5 splits `name` anyway.
- **A shorter way after a signup** (2026-12-27): the confirmation email has a button "Konto anlegen" that opens the form
  with the details of the signup filled in, without a login link in between. Its link works 24 hours and can only
  create an account. Details: [login.md](../implementation/login.md#from-the-confirmation-of-a-signup).
- **Consent is stored** as time and version of the text (`consentAt`, `consentVersion`, texts in `src/lib/consent.ts`).
  The page sends the version it showed, so nobody can agree to a text they haven't seen.
- **Everyone is asked for consent, not only volunteers:** experts, admins and former experts at their next login, invited
  people when they choose a password. The server refuses the login without it. The privacy text must therefore
  announce it for all accounts.
- **Limits for addresses without an account:** 5 emails per address and day, 100 per hour for all of them together.
  Both keep the answer unchanged. People with an account have their own limit, so a flood never locks them out.
- **Creating an account doesn't use up the link.** The page logs in with it right afterwards, through the same check
  as every other login.
- **The last step of a login** checks role, status and session version again in the same transaction that uses up the
  link. A promotion during a login therefore can't leave a staff session that was opened by the link alone.
- **Accounts with created actions** (former experts) are anonymized on self-deletion, as when an admin deletes them.
- An address that already has an account is now refused with a message when an admin enters it for another person;
  before, this ended in a server error.
- `lastActiveAt` is set at every login of every role, and when someone becomes a volunteer.
- **Privacy text:** in `src/app/(public)/privacy/account-sections.tsx`, recorded as plain text in
  `src/__tests__/golden/privacy/account-sections.txt`.

## Step 3: "Meine Anmeldungen" (`/manage/my-signups`)

| Operation | Behavior |
|---|---|
| Create | Button "Für weitere Aktionen anmelden" leads to the public list; the form is prefilled |
| Read | Own signups, upcoming first, with date, time, address, contact and status |
| Update | First name, last name, phone, Signal name, per signup; checkbox to apply the change to all other upcoming signups. Not possible once the action has started |
| Delete | Unsubscribe with a confirmation step |

- API: `GET /api/me/signups`, `PATCH` and `DELETE /api/me/signups/[signupId]`.
- **Ownership:** a signup belongs to the account with the same email address. The address comes from
  the database, never from the request. Every login confirms the mailbox, so this is safe, and signups
  made without logging in appear too. Someone else's signup answers 404.
- If an admin changes the address of an account, signups under the old one no longer appear there.
  The unsubscribe links in emails still work.
- Unsubscribing shares its code with the email link, including the `UNSUBSCRIBE` log entry.
  Without it, contacts would not learn about it in the daily summary.
- Responses never contain `cancelToken`.
- Unsubscribe links in emails stay: they are the quickest way and need no login.
- `/my-signups?email=…` from old emails leads to the login with the address filled in.
  `/api/signups/send-overview` and its email are removed.

### As built

- `/my-signups?email=…` checks the session first: people who are logged in go straight to the page. The confirmation
  email has this link for people with an account, as the button "Meine Anmeldungen ansehen".
- Signups for actions that have started or are cancelled can only be viewed on the page. The API still lets people
  withdraw them, like the link in the email.
- Addresses are compared exactly, not ignoring case: with Prisma, that would treat `_` in an address as a wildcard
  and could show someone else's signups. All addresses are stored in lower case. The removed `send-overview` had
  this weakness.
- The button is called "Von der Aktion abmelden", because "Abmelden" is the logout in the menu.
- Unsubscribing twice at the same time (page and email link) writes one log entry.

## Step 4: prefilled signup form

- New optional profile fields: first name, last name, phone, Signal name. They are edited in
  "Mein Konto" or saved with a checkbox "Angaben für die nächste Anmeldung merken" in the form.
- `users.name` is one field, the form needs two. Add `firstName` and `lastName`, split existing names
  at the last space, and let people correct them. `name` is kept as "first last", written by one
  helper, so all existing displays keep working.
- Prefilled fields stay editable, for example to sign up a friend. The consent checkbox is never
  prefilled.
- The embedded form (`/embed`) isn't prefilled: browsers don't send the session cookie there.

### As built

- The checkbox "Angaben für die nächste Anmeldung merken" is never ticked in advance. The page saves the details
  with `PATCH /api/me` after the signup, so `POST /api/signups` stays public and unchanged. If only saving fails,
  the page says so without casting doubt on the signup.
- In "Mein Konto", only the first name is required. "Konto anlegen" still asks for one field and
  splits it, unless there is a signup with this address: then it shows its details in separate fields.
- The consent text names phone and Signal name. It wasn't live yet, so it was changed without a new version.
- Admins don't see phone and Signal name of an account. When an admin saves an unchanged name, the way the person
  split it stays.

## Navigation and account page

- Volunteers: "Meine Anmeldungen", "Mein Konto", "Abmelden". Experts and admins get "Meine
  Anmeldungen" as an additional entry.
- `/manage` leads volunteers to "Meine Anmeldungen". The public header shows them that label instead
  of "Zum internen Bereich", and the shell must not call them "Expert*in".
- "Mein Konto" gets the contact details. The password card is hidden for volunteers, who have none.
- New in "Mein Konto" for volunteers: "Konto löschen".

## Places that count or list users

- User administration: staff by default, volunteers in a separate filter. Admins need them for
  promotions and deletion requests.
- The user count in the statistics currently counts every account and must count staff only.
- Experts don't see volunteer accounts, only signups for their actions, as today.

## Privacy

Today everything about a volunteer is deleted 72 hours after the action. An account lasts longer and
shows that someone supports the party: political opinion, Art. 9 GDPR. Therefore:

- Accounts are only created on request, with a clear explanation and explicit consent.
- People can delete their account themselves at any time. Open signups remain and can be
  removed first; the dialog says so.
- Inactive accounts are cleaned up in two steps, see below. The accounts of experts and
  admins are deleted by an admin when they no longer manage actions; the privacy page names no date.
- Signups are still deleted after 72 hours. **No participation history is stored for now.**
- The privacy page needs new text on accounts, the cleanup with its deadlines, and cookies. We write
  it ourselves for the launch; the DPO check follows (see "Follow-ups").

### Cleanup of inactive accounts

1. **Notice:** after 12 months without activity, the person gets an email: the account will be deleted
   on a given date, 30 days later. It has a button "Konto behalten".
2. **Reminder:** a second email 7 days before that date.
3. **Keep:** the button opens a page with one confirmation click, no login needed. The account then
   stays for another 12 months. Logging in has the same effect.
4. **Deletion:** without a response, the account is deleted on that date. Signups are not affected;
   they have their own 72-hour rule.

Rules:

- Applies only to `VOLUNTEER`. Staff accounts are never touched.
- **No deletion without notice:** the 30 days start only when the notice was sent successfully. If
  sending fails, the next run tries again. If the reminder can't be sent, deletion waits too.
- Just opening the link does nothing, because mail scanners open links.
- The link can only keep the account. It doesn't log anyone in and shows no personal data, so it can
  safely stay valid until the deletion date.
- Right before deleting, the job checks role, activity and notice again in the same database
  statement, so a login at the last moment counts.
- Own cron job `POST /api/cron/cleanup-accounts`, daily, separate from `cleanup-signups`. It must be
  added to the scheduled tasks in Coolify. The audit log records IDs and counts only.

### Cleanup as built

- Details and deadlines: [login.md](../implementation/login.md#inactive-accounts).
- Deadlines count in calendar days in Berlin, so the account is deleted on the day named in the emails.
- **A late reminder moves the deletion:** there are always 7 days between the two, and the reminder names the later
  day.
- **Accounts an admin has deactivated are left alone.** Deleting them would let the person create a new account.
- The page behind the link doesn't ask the server anything until the button is pressed.
- An account of a former expert with created actions is anonymized, like on self-deletion.

## Later: statistics

"How many people took part?" needs its own plan, because the data doesn't exist today:

- Signups are deleted after 72 hours; only a count per action remains.
- A signup is not attendance. That would need the contact to tick off who came.
- Accounts are voluntary, so figures based on them only cover part of the volunteers.
- A personal history needs a separate, optional consent. Hashed email addresses are still personal
  data, so they don't avoid this.

A count of attendees per action, without names, would answer much of the question with little effort.

## Database

- `Role`: `VOLUNTEER`; `User.password` becomes optional
- `User`: `firstName`, `lastName`, `phone`, `signalName` (all optional)
- `User`: `lastActiveAt` (set at login and by "Konto behalten"), `deletionNoticeSentAt`,
  `deletionReminderSentAt`. The last two are cleared on any activity. The "Konto behalten" link needs
  no token table: it is signed with the server secret for its own purpose and contains user ID and
  notice date, so the links in both emails work, and stop working once the notice is cleared.
- `EmailType`: `ACCOUNT_DELETION_NOTICE`; tokens and login email are those of the staff plan

PostgreSQL can't use a new enum value in the transaction that adds it. The migration must only add the
value. Rolling back to old code is unsafe once volunteer accounts exist, unless step 1 is included.

## Tests

- Access list for all routes and roles (step 1); volunteers are redirected from all other pages.
- Link for a staff address opens no session without the password. Promotion and demotion end all sessions.
- Token: single use, expiry, parallel redemption; no account before "Konto anlegen".
- Volunteer A can't read, change or delete signups of B.
- Unsubscribing appears in the daily summary. Started actions can't be edited.
- Self-service account deletion.
- Cleanup: notice after 12 months, reminder, deletion only 30 days after a sent notice; no deletion
  when sending failed; keeping or logging in resets everything; staff accounts are never affected;
  opening the link without confirming changes nothing.
- E2E as volunteer: login, prefilled signup, edit, unsubscribe. Golden masters for the new role; add
  the page to the width test.

## Order of work

1. Fail-closed authorization, deployed on its own
2. Staff login from the other plan, which provides tokens and the confirm page
3. Volunteer login, account page, self-service account deletion
4. "Meine Anmeldungen"
5. Prefilled form
6. Cleanup of inactive accounts

Parts 3 and 4 go live together, with the new privacy page. Part 6 can follow, because the first
notices are due 12 months after launch at the earliest. `lastActiveAt` must be recorded from part 3
on, and the privacy page describes the cleanup from the start, so part 6 must not be forgotten.

## Follow-ups

- DPO check of the privacy text: accounts and consent (Art. 9 GDPR), the 12-month and 30-day
  deadlines, 7-day sessions. Adjust text and deadlines if needed.

No open decisions.
