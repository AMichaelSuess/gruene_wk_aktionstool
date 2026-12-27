# Login: what is needed, and how long it lasts

How the login works now. The reasons are in the plan,
[staff-login-2fa.md](../planning/staff-login-2fa.md); what to do when nobody can log in is in
[coolify-deployment.md](../deployment/coolify-deployment.md#nobody-can-log-in-emergency-access).

## What you need, by role

| Who | New browser | Trusted browser |
|---|---|---|
| Expert, admin | Link from an email **and** password | Password only |
| Volunteer | No account, no login. Unsubscribing works with the personal link from the email | – |
| Role this version doesn't know | Can't log in | Can't log in |

Experts and admins log in by the same rules. The role in the database decides, at the moment of the login.
There is no login with the link alone or the password alone.

Volunteer accounts are planned, not built: [volunteer-signup-management.md](../planning/volunteer-signup-management.md).

## How long things last

| What | Lasts | Ends early when | Set in |
|---|---|---|---|
| Login link | 15 minutes, one login | it is used, or after 5 wrong passwords | `LOGIN_LINK_MINUTES` in `src/lib/login-link-config.ts`, `MAX_ATTEMPTS` in `src/lib/login-link.ts` |
| Session | 7 days from the login; using the app doesn't extend it | logout, new password, new email address, account deactivated or deleted | `MAX_SESSION_AGE_MS` in `src/lib/auth.ts` |
| Invitation to a new account | 7 days, one use | it is used, a newer link is sent, the email address changes, or the account is deactivated | `INVITATION_DAYS` in `src/lib/login-link-config.ts` |
| Link for a new password | 24 hours, one use | the same, or the person changes their password | `RESET_LINK_HOURS` in the same file |
| Trusted browser | 30 days from the login where the box was ticked; later logins don't extend it | new password or new email address | `MAX_AGE_SECONDS` in `src/lib/trusted-browser.ts` |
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

Every new password is announced by email, whether it was set with a reset link or under "Mein Konto". Only an
invitation is not: there was no password before. The emergency script sends no email.

**Admins must call the person before sending a reset link.** Whoever has taken over a mailbox could otherwise
ask for a reset by email and get in with the link.

These links are in a table of their own (`password_tokens`): a login link can't set a password, and a password
link can't log in.

## Limits

All windows are 15 minutes unless noted. The counters are in memory: a restart or deployment resets them.

| What | Limit | Effect |
|---|---|---|
| Login emails per account | 3 | No further email; the page shows the same answer as always |
| Requests for a login email per IP | 20 | Error message |
| Wrong passwords per account and IP | 5 | This account can't log in from this IP |
| Wrong passwords per account, all IPs | 50 | This account can't log in |
| Failed logins per IP | 20 | Nobody can log in from this IP |
| Opened links that don't work, per IP | 20 per minute | Error message |

Wrong passwords count against the password they were typed for: after a reset, the new one works right away.

They are set in `src/lib/credentials.ts`, `src/app/api/login-links/` and `src/app/api/password-links/`.
