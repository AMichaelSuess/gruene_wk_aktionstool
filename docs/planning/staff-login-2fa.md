# Plan: one login for everyone, two steps for staff (email link + password)

Status: built, 2026-12-27, not deployed yet (see "As built" and "Rollout"). Applies to experts and admins. Volunteers are covered by
[volunteer-signup-management.md](volunteer-signup-management.md).

## Decisions

- **One login for everyone, always starting with the email address.** Nobody has to know their role.
- Experts and admins confirm a link sent to their email address **and** then enter their password.
  Volunteers, once they have accounts, only need the link.
- No self-service password reset. An admin sends a link to choose a new password (first planned: a new
  password, passed on via Signal; see "As built").
- No passkeys for now. They can later replace the email step without changing the rest.
- Sessions last 7 days from login, without an inactivity limit (today: 24 hours without use, at
  most 7 days).
- Browsers can be trusted for 30 days, for admins too.
- No shared mailboxes are in use.

## Why

Today a password is enough to read and export volunteer data. With the second step, a leaked,
reused or phished password no longer is, and neither is a hacked mailbox.

Limits:

- If someone uses the same password for their mailbox and this app, one leak opens both.
- NIST SP 800-63B does not accept email as an authentication factor. This is a pragmatic
  improvement, not formal MFA. The rewrite still plans for real MFA.
- Without working email, nobody can start a new session (see "Emergency access").

## Login flow

1. `/login` has one field, the email address, and the button "Weiter".
2. The page always answers: "Wenn es zu dieser Adresse ein Konto gibt, haben wir dir eine E-Mail
   geschickt. Bitte öffne den Link darin." The email is sent after the response, so neither text nor
   timing reveals which accounts exist.
3. The link opens `/login/confirm#token=…`. The page asks the server what is needed for this token:
   - **Expert or admin:** the page shows the address and a password field.
   - **Volunteer** (from the volunteer plan): just the button "Jetzt anmelden".
4. The login happens in the browser where the link was opened.

In a trusted browser (see below), staff skip the email: after "Weiter", the password field appears
right away.

Until volunteer accounts exist, unknown addresses get no email.

### Why email first

- One simple start for everyone.
- Strangers can no longer guess passwords: without the mailbox or a trusted browser, they never reach
  the password check.
- Better protection from phishing: the password is entered on a page opened from our own email.
- The price: anyone who knows an address can trigger login emails to it. Rate limits keep this small,
  and an unexpected email no longer means that someone knows the password.

### Rules

- **The server decides by the current role in the database, never by the token or the page.** For
  `EXPERT` and `ADMIN`, a token without the correct password never creates a session.
- 256-bit random token, valid for 15 minutes, usable once. The database holds only its SHA-256 hash.
- The token is used up only when the login succeeds, so a mistyped password needs no new email. After
  5 wrong passwords the token is invalid. The existing limits for wrong passwords stay as well.
- The token is in the URL fragment, so it reaches neither server nor proxy logs.
- Opening the page changes nothing. Mail scanners open links.
- A link instead of a code: a code can be typed into a fake login page.
- The email says: "Du wolltest dich nicht anmelden? Dann kannst du diese E-Mail ignorieren."
- At most 3 emails per address in 15 minutes, plus a limit per IP. The window is as long as a link is
  valid: someone who uses up the limit for another person's address doesn't lock them out, because
  the links arrive in the owner's mailbox and work. A daily limit would allow such a lockout, so there
  is none.
- The address is a read-only `username` field next to the password, so password managers fill it in.

### Trusted browser

With 7-day sessions, regular users would otherwise need an email every week. The confirm page has an
unticked checkbox "Auf diesem Gerät 30 Tage lang nur nach dem Passwort fragen". It sets a signed, `HttpOnly`, `Secure`, `SameSite=Lax` cookie with user ID,
`sessionVersion` and expiry. The password is still required every time.

### Session length

`session.maxAge` in `src/lib/auth.ts` goes from 24 hours to 7 days. `MAX_SESSION_AGE_MS` (7 days from
login) stays, so using the app does not extend a session. The price: on a shared computer, someone
who forgets to log out stays logged in for up to 7 days instead of 24 hours. The check of status, role
and `sessionVersion` every 5 minutes still ends sessions early when needed. The privacy page states
the current 24 hours and must be updated.

### What ends access

`sessionVersion` is stored in the session and the trusted-browser cookie. Raising it invalidates both;
running sessions notice within 5 minutes, as today. It already goes up on every password change; it
must also go up **when an email address changes**, because that address is now part of the login.
Open login tokens for the old address no longer match the account.

## Password reset by an admin

**Replaced by links, see "As built".** The original plan:

This already works on the user's edit page, and it ends all sessions. Improvements:

- A button "Neues Passwort erzeugen" creates a strong random password and shows it once, so nobody
  invents weak ones. The same button is used when creating a user.
- New field `mustChangePassword`: set when an admin sets someone else's password, cleared when the
  person changes it. Until then, every internal page redirects to the account page.
- The person gets an email that their password was reset, without the password. If the email address
  changes, the **old** address is notified.
- Advice for admins: switch on disappearing messages in Signal, and confirm who is asking, for
  example with a call. A reset request is a classic trick.

There should always be at least two admins, so that one can reset the other.

## Emergency access

`prisma/login-link.ts` prints a login link for an existing active account. For staff, the password is
still required, so the script can also set a new one (`--reset-password`). It is bundled into the
image like `bootstrap.ts` and run in the container's terminal. It covers email outages and the last
remaining admin. Whoever can run it already has access to the database, so it adds no new risk.

In development, the link is also printed to the console, because SMTP is usually empty there. This
must depend on `NODE_ENV`, never on SMTP being empty.

## Changes

### Database (one additive migration)

- `LoginToken` (`login_tokens`): `id`, `tokenHash` (unique), `email`, `failedAttempts`, `expiresAt`,
  `createdAt`. It holds the address instead of a user ID, so volunteers without an account can use the
  same table later.
- `User.mustChangePassword Boolean @default(false)`
- `EmailType`: `LOGIN_LINK`, `ACCOUNT_NOTICE`

### Server

| File | Change |
|---|---|
| `src/app/api/login-links/route.ts` (new) | Takes the address; answers "check your email", or "password" if this browser is trusted for it |
| `src/app/api/login-links/lookup/route.ts` (new) | Tells the confirm page what a token needs; read-only |
| `src/lib/login-link.ts` (new) | Create, look up and redeem tokens |
| `src/lib/credentials.ts` | Checks the password only together with a valid token or trusted-browser cookie |
| `src/lib/trusted-browser.ts` (new) | Sign and check the cookie |
| `src/lib/auth.ts` | Credentials provider takes token or address, plus password; `maxAge` 7 days; `mustChangePassword` in the session |
| `src/proxy.ts` | Redirect to the account page while `mustChangePassword` is set |
| `src/app/api/users/`, `src/app/api/me/password/` | Set and clear `mustChangePassword`, raise `sessionVersion` on email change, send notices |
| `src/app/api/cron/cleanup-signups/` | Delete expired login tokens |
| `src/lib/config-check.ts` | Empty `SMTP_HOST` stops a production start, because nobody could log in |
| `src/lib/audit.ts` | `LOGIN_LINK_SENT`, `LOGIN_SUCCEEDED` |

Notes:

- The old login with address and password alone must be **removed**, not just hidden. Otherwise the
  email step could be skipped by calling the API directly.
- Redeem with a single atomic `delete` by `tokenHash`, after checking expiry, `active` and, for staff,
  the password. Two parallel requests must not both succeed. Count failed attempts atomically too.
- Check early that a cookie can be set while NextAuth handles the login. If not, set it in a
  separate request right after the login.

### Pages, emails and docs

- `/login` (address, "check your email", password in trusted browsers), `/login/confirm`, user pages, account page
- Email templates: login link, account notice
- Privacy page (login emails, session length, trusted-browser cookie), expert guide, glossary,
  `coolify-deployment.md` (first login needs working SMTP, emergency script)

## Tests

- Staff: neither link nor password alone creates a session, also when calling the API directly.
- Same answer for known, unknown and inactive addresses.
- Token: single use, expiry, parallel redemption, inactive user, invalid after 5 wrong passwords,
  still valid after one.
- Trusted browser: accepted with password only, rejected when forged, expired, from another user or
  after a password change.
- Email change ends sessions; `mustChangePassword` redirects and is cleared.
- E2E: the setup opens a link for a token it writes to the E2E database and enters the password,
  because the mail sink drops all mail. Update golden masters for the changed pages and emails.

## Rollout

1. Check that the mailbox of every active account works.
2. Test delivery from production to the providers the team uses, including the spam folder.
3. Announce it to the experts with a short explanation.
4. Deploy at a quiet time, not right before a campaign weekend. Running sessions stay valid.
5. Test the emergency script once in production.

Rollback: deploy the previous version. The migration only adds things, so old code keeps working.

## Order of work

1. Token helper, migration, login flow, confirm page, emergency script, tests
2. Trusted browser
3. Admin reset: generated password, forced change, notices
4. Docs, privacy page, expert guide

Parts 1 and 2 should go live together, otherwise everyone needs an email at least once a week.

## As built

Built as planned. `cookies().set()` works inside the `authorize` function of NextAuth, tried out against a
production build: the trusted-browser cookie arrives together with the session cookie, and a rejected
login sets neither. The separate request was not needed.

Details the plan left open:

- **Login limits.** A request without a valid link or trusted browser never reaches the password check, so
  it counts only against the IP. Strangers can no longer lock someone's account by guessing.
- **Email limit.** The 4th request for an address within 15 minutes gets the same answer as before, but no
  email; otherwise the limit would reveal which accounts exist. The log shows it as `LOGIN_LINK_LIMITED`.
  The limit per IP is 20 requests in 15 minutes and does show an error.
- **Looking up a link** is limited to 20 links that don't work per minute and IP. Links that work don't count,
  so people who share an address don't get in each other's way.
- **Wrong passwords** are counted before the password is compared, so parallel requests can't get more than
  5 tries out of one link.
- **Audit log.** `LOGIN_FAILED` has a `reason`: `password`, `noProof` (no valid link or trusted browser) or
  `locked`. Attempts during a lockout used to leave no trace; now they are logged once a minute per source.
  `LOGIN_LINK_SENT` says whether the mail server took the email (`sent`). `LOGIN_LINK_REFUSED` says why
  someone got none (`noAccount`, `inactive`, `role`), with a hash instead of the address.
- **Links instead of passwords from an admin** (changed after trying it out). Invitations and resets are emailed
  links to choose a password. The way over Signal was tedious: temporary password, own password, two login
  emails. It also meant that an admin knew the password and that it stayed in a chat. The price: during a reset,
  a hacked mailbox plus an admin who doesn't check who is asking is enough to get in. So the page tells admins to
  call first. How it works: [login.md](../implementation/login.md).
- **Notices** go only to active accounts.
- **After a forced change** (only after the emergency script) the person logs in once more with a new email: the change raises
  `sessionVersion`, which ends the session and any trust given just before.
- `mustChangePassword` redirects the internal pages. The API routes don't check it: the person has proven
  mailbox and password at that point.
- `signIn()` gets an explicit `redirectTo`. Without it, NextAuth would store the address of the page,
  including the token, in its callback cookie.
- **The address next to the password** is plain text. The planned read-only field looked editable, so it is
  now invisible and only there for password managers.
- The cookie is called `__Host-trusted-browser` under https and `trusted-browser` on localhost.

For the volunteer plan: `login_tokens` holds only the address, and `/api/login-links/lookup` answers with
`needs: "password"`, so a role that needs only the link can get another value. Until then `isStaff()` keeps
every other role out, at the request for a link, at the lookup and at the login.
