# Login: what is needed, and how long it lasts

How the login works now. The reasons are at the end, in [Why it works this way](#why-it-works-this-way); what to do when
nobody can log in is in
[coolify-deployment.md](../deployment/coolify-deployment.md#nobody-can-log-in-emergency-access).

## What you need, by role

| Who | New browser | Trusted browser |
|---|---|---|
| Expert, admin | Link from an email **and** password | Password only |
| Volunteer with an account | Link from an email; no password | Doesn't exist: the cookie alone would log them in |
| Address without an account | The link leads to "Konto anlegen", see below | – |
| Inactive account | Can't log in and gets no email; the login page doesn't say so | Can't log in |
| Role this version doesn't know | Can't log in | Can't log in |

In addition, everyone must once have agreed to having an account, see [Consent](#consent).

Everyone uses the same login page and doesn't need to know their role. The role in the database decides, at the
moment of the login, never the link or the page. For experts and admins there is no login with the link alone or
the password alone; one without a password can't log in at all. What each role needs is in the table `ROLES` in
`src/lib/roles.ts`.

Opening a link never changes anything, because mail scanners open links too. A volunteer presses
"Jetzt anmelden", someone without an account "Konto anlegen".

The role is the one in the chapter whose address is open, see [Several chapters](#several-chapters).

Taking part in an action needs no account. Unsubscribing works with the personal link from the email.

## Volunteer accounts

- **Creating:** only with "Konto anlegen" (`POST /api/accounts`), behind a login link or the link in the confirmation
  of a signup, see below. Both links show that the person owns the mailbox. Neither a signup nor the request for a link
  creates an account, and an admin can't create one for a volunteer either: it needs the person's consent.
- **One per address:** the database guarantees it, also for parallel requests. An address with an inactive account
  can't get a new one.
- **Pages:** volunteers open only "Meine Anmeldungen", where the login leads them, and "Mein Konto". The list is
  `PAGES_FOR_EVERYONE` in `src/lib/roles.ts`.
- **Deleting:** "Konto löschen" under "Mein Konto" (`DELETE /api/me`). Signups stay, the dialog says so. If the
  person created actions as an expert earlier, the account is anonymized instead, so the actions stay. Experts and
  admins can't delete their own account; an admin does it.

### From the confirmation of a signup

The confirmation email of an address without an account has a button "Konto anlegen", so nobody needs a second email
(`src/lib/account-link.ts`, page `/login/create-account`):

- The page fills in name, phone and Signal name from the latest signup with this address. The person can change them;
  they are saved only with the button. The same happens behind a login link.
- The link works **24 hours**, once, because people read a confirmation hours later. In return it can do less than a
  login link: it is in a table of its own (`account_tokens`) and only creates an account for an address that has none.
  It never logs in to an existing one, whatever its role. After creating the account, the page logs in with a new
  login token from the answer, through the usual checks.
- If there is an account already, the email has "Meine Anmeldungen ansehen" instead; for a deactivated one it has
  neither. This is decided after the response, and the page after a signup says the same to everyone, so neither text
  nor timing shows who has an account.
- Accepted risk: whoever gets a forwarded confirmation within 24 hours could create the account and see the signups of
  this address. The email asks not to forward it. The owner of the mailbox can still log in and delete the account.

### Own signups

A signup belongs to the account with the same email address (`src/lib/my-signups.ts`). The address is read from the
database on every request. This is safe because every login shows access to the mailbox. Signups made without logging
in therefore appear too. If an admin changes the address of an account, signups under the old one no longer do; their
unsubscribe links keep working.

### Inactive accounts

`POST /api/cron/cleanup-accounts` runs daily, for active volunteer accounts only (`src/lib/account-cleanup.ts`):

| Step | When | Needs |
|---|---|---|
| Notice by email | 12 months after the last login | – |
| Reminder by email | 7 days before the deletion | A sent notice |
| Deletion | 30 days after the notice, and at least 7 days after the reminder | Both emails sent |

- An email that can't be sent starts no deadline; the next run tries again. "Sent" means that the mail server accepted
  it: a full or closed mailbox isn't noticed.
- A login, or the link "Konto behalten" in both emails, starts the 12 months again, up to the last moment: the
  statement that deletes checks the times again.
- The link leads to `/login/keep-account`. Opening it changes nothing, a click keeps the account. It is signed with
  `NEXTAUTH_SECRET`, belongs to one notice, logs nobody in and shows no personal data. A new `NEXTAUTH_SECRET` breaks
  the links that are out; logging in still works.
- Accounts an admin has deactivated stay: deleting one would let the person create a new one. An admin deletes them.

### Changing the role

| Change | What happens |
|---|---|
| Volunteer → expert or admin | All sessions end. The person gets a link to choose a password; until then they can't log in |
| Expert or admin → volunteer | All sessions and trusted browsers end. Password, teams and open password links are deleted. From now on, the link alone logs in |
| Expert ↔ admin | Nothing changes for the login |

A login that is running while an admin changes the role fails: the last step checks role and session version again.

## Several chapters

One account per address, for all chapters. What someone is in a chapter is their membership (`src/lib/members.ts`): role,
active or not, teams. Name, password, consent, language and last activity belong to the account.

- **A session counts in one chapter.** It names the chapter, and at any other address it is worth nothing, although
  all use the same signing secret. The same goes for login links, password links, links from a signup confirmation and
  trusted browsers. Whoever belongs to several chapters logs in once at each address; the menu leads to the others.
- **A link alone never opens an account that manages actions anywhere.** An expert in one chapter who is a volunteer in
  another needs the password there, too, if they have chosen one.
- **Joining:** behind a login link, someone with an account from another chapter gets "Konto auch hier nutzen" instead of
  "Konto anlegen", with the consent, and becomes a volunteer there (`POST /api/accounts/join`). The link in a signup
  confirmation can't do that: it works for a day and never opens an existing account.
- **Inviting:** if the address already has an account, the admin gets the same answer as for a new one and sees the name
  they typed until the person logs in there. The person gets an email.
- **Removing:** "Entfernen" ends the membership with its teams. The account is deleted, or anonymized if the person
  created actions, with the last one. "Konto löschen" under "Mein Konto" deletes it in every chapter, and the page names them.
- **Name and address** of someone who also belongs to another chapter are changed only by a platform admin; otherwise an
  admin here could take over an account there. Accepted: changing the address of an account to one that exists
  elsewhere answers that it is taken, so an admin can find out that there is an account.
- **The password** is changed under "Mein Konto" only in a chapter where the person manages actions.
- **Inactive accounts** count as one, whatever the number of chapters: only accounts that are a volunteer everywhere are
  deleted, and the emails come from the chapter they have belonged to longest.
- **An archived chapter** has no logins, and its sessions end. "Konto behalten" still works at its address; the emails about
  an inactive account come from there only if the person belongs to no other chapter.
- **Platform admins** are admins of every chapter and need no membership. They log in at each address with the
  link and their password, like everyone with several chapters. The right belongs to the account and is changed only on the
  server ([configuration.md](../configuration.md#who-may-change-the-settings)), so nothing that happens in a chapter ends
  it. All other platform admins get an email about every change, so nobody becomes one unnoticed.
- **The first admin** of a new chapter is invited by a platform admin, who switches to it once it is live.
- **Limits:** those for login emails count per chapter, the one for wrong passwords per account.

## Consent

An account shows that someone supports the party, which is a political opinion (Art. 9 GDPR). So everyone agrees
once, whatever their role: when creating the account, when choosing a password with a link, or at the next login. The
server refuses the login without it. **Whoever doesn't agree can't log in any more**, experts and admins included.

The database stores when someone agreed and to which version of the text (`consentAt`, `consentVersion`), nothing
else. The texts are in `src/lib/consent.ts`; one that was live must never be changed, only followed by a new version.
A new version doesn't ask people again by itself. One exception: the texts of 2026-12 named one chapter only, so whoever agreed to
one of them is asked again as soon as they belong to a second chapter (`needsConsent()`).

Each language has its own version (`2027-01` is German, `2027-01-en` English), so the database also shows in which
language someone agreed. The form sends the version it showed, the server accepts the current version of every language
and stores exactly the one it was sent. Someone who has agreed in one language is not asked again in the other.

## How long things last

| What | Lasts | Ends early when | Set in |
|---|---|---|---|
| Unused volunteer account | 12 months, plus 30 days after the notice | the person deletes it; a login or "Konto behalten" starts again | `src/lib/account-cleanup-config.ts` |
| Login link | 15 minutes, one login | it is used, or after 5 wrong passwords | `LOGIN_LINK_MINUTES` in `src/lib/login-link-config.ts`, `MAX_ATTEMPTS` in `src/lib/login-link.ts` |
| Session | 7 days from the login; using the app doesn't extend it | logout, new password, new email address, change between volunteer and expert or admin, account deactivated or deleted | `MAX_SESSION_AGE_MS` in `src/lib/auth.ts` |
| Invitation to a new account | 7 days, one use | it is used, a newer link is sent, the email address changes, or the account is deactivated | `INVITATION_DAYS` in `src/lib/login-link-config.ts` |
| Link for a new password | 24 hours, one use | the same, or the person changes their password | `RESET_LINK_HOURS` in the same file |
| Trusted browser | 30 days from the login where the box was ticked; later logins don't extend it | new password, new email address, or becoming a volunteer | `MAX_AGE_SECONDS` in `src/lib/trusted-browser.ts` |
| Password from the emergency script | no time limit, but internal pages open only after it was changed | – | `mustChangePassword` in the database |

- Running sessions notice a change of password, address, role, teams or status within 5 minutes
  (`CHECK_INTERVAL` in `src/lib/auth.ts`).
- **Logging out doesn't end the trust.** The next login in that browser still needs only the password.
- **Deactivating an account only suspends the trust.** Nobody can log in to an inactive account, but if it is
  activated again within the 30 days, its trusted browsers count again. Set a new password to end the trust.
- After changing the password under "Mein Konto", the person is logged out everywhere and needs a new email
  for the next login.

## Invitation and forgotten password

Nobody but the person ever knows their password. An admin only sends a link (`src/lib/password-link.ts`), always
to the address of the account:

- **New account:** the page for new users sends an invitation. Until the person has chosen a password, the edit
  page offers to send it again.
- **Forgotten password:** the edit page sends a link for a new one. The old password works until then, so a
  reset by mistake locks nobody out.

With the link the person chooses a password and is logged in right away. All other sessions, trusted browsers
and links of the account end. There is no reset without an admin.

Nobody can send a link to a platform admin or change their address in the app, otherwise an admin could take over that
account and its rights. Both work on the server only: `login-link --reset-password` and `platform-admin --new-address`.

Every new password is announced by email, whether it was set with a reset link or under "Mein Konto". Only an
invitation is not: there was no password before. The emergency script sends no email.

**Admins must call the person before sending a reset link.** Whoever has taken over a mailbox could otherwise
ask for a reset by email and get in with the link.

Volunteers have no password. No link, no page and not the emergency script can give them one; that takes an admin
who makes them an expert or admin.

These links are in a table of their own (`password_tokens`): a login link can't set a password, and a password
link can't log in.

## Limits

All windows are 15 minutes unless noted. The counters are in memory: a restart or deployment resets them.

| What | Limit | Effect |
|---|---|---|
| Login emails per account | 3 | No further email; the page shows the same answer as always |
| Login emails to an address without an account | 5 per day | The same |
| Login emails to all addresses without an account together | 100 per hour | The same. People with an account still get theirs |
| Requests for a login email per IP | 20 | Error message |
| Wrong passwords per account and IP | 5 | This account can't log in from this IP |
| Wrong passwords per account, all IPs | 50 | This account can't log in |
| Failed logins per IP | 20 | Nobody can log in from this IP |
| Links that don't work (login, password, "Konto behalten"), per IP | 20 per minute | Error message |

The two limits for addresses without an account exist because the form could otherwise be used to flood strangers
with mail. The log shows a reached limit as `LOGIN_LINK_LIMITED`.

Wrong passwords count against the password they were typed for: after a reset, the new one works right away.

They are set in `src/lib/credentials.ts`, `src/app/api/login-links/`, `src/app/api/accounts/` and
`src/app/api/password-links/`.

## Why it works this way

Decided and built in December 2026. Read this before changing one of these points.

### Email first, for everyone

- One simple start: nobody has to know their role.
- Strangers can't guess passwords. Without the mailbox or a trusted browser, they never reach the password check.
- People enter their password on a page opened from our own email, which makes phishing harder.
- The price: anyone who knows an address can trigger login emails to it. The limits keep this small.

### Two steps for experts and admins

They can read and export volunteer data. With two steps, a leaked, reused or phished password alone is not enough, and
neither is a hacked mailbox alone. The old login with address and password alone was removed, not just hidden, because
the email step could otherwise be skipped by calling the API.

What this doesn't solve:

- If someone uses the same password for their mailbox and this app, one leak opens both.
- NIST SP 800-63B doesn't accept email as an authentication factor. This is a pragmatic improvement, not formal MFA.
  Passkeys could later replace the email step without changing the rest.
- Without working email, nobody can start a new session, except with the emergency script.

### Links

- **A link instead of a code:** a code can be typed into a fake login page.
- **The token is in the part of the address after `#`,** which browsers don't send, so it is in no server or proxy log.
  For the same reason, `signIn()` gets an explicit `redirectTo`: without it, NextAuth would store the address of the
  page, including the token, in a cookie.
- **The email limit of an account lasts 15 minutes, as long as a link is valid.** Someone who uses up the limit for
  another person doesn't lock them out: the links arrive in the owner's mailbox and work. A daily limit would allow such
  a lockout, so accounts have none.

### Sessions and trusted browsers

- Sessions last 7 days, so people don't have to log in all the time. The price: whoever forgets to log out on a shared
  computer stays logged in for up to 7 days.
- With 7-day sessions, regular users would need an email every week. That is what trusted browsers are for.

### Passwords

- **Admins send links, not passwords.** Passing on a temporary password via Signal was tedious, the admin knew it, and
  it stayed in a chat. The price: during a reset, a hacked mailbox and an admin who doesn't check who is asking are
  enough to get in. That is why admins must call first.
- **No reset without an admin:** otherwise a hacked mailbox alone would be enough.
- `mustChangePassword` redirects pages only; the API routes don't check it. At that point, the person has already proven
  mailbox and password.

### Volunteers

- **The link alone is enough:** the account shows only the person's own data, and a password would be one more hurdle.
- **An account is an offer, never a requirement,** and exists only after "Konto anlegen". So nobody can create one for
  someone else's address, and nobody gets one without asking.
- **No participation history is stored.** Signups are still deleted after 72 hours, with or without an account. What a
  history would need is in [participation-statistics.md](../planning/participation-statistics.md).
- **Addresses are compared exactly,** not ignoring case: with Prisma, that would treat `_` in an address as a wildcard
  and could show someone else's signups. All addresses are stored in lower case.
