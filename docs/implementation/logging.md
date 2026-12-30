# Logging

What the server writes to its log, at which level, and how personal data stays out of it. How to use the log to find a
problem: [coolify-deployment.md](../deployment/coolify-deployment.md#common-problems).

## Format

`src/lib/log.ts` writes one line per event to stdout (errors to stderr), nothing else. Where the lines are kept is up to
the server: [logs-loki-grafana.md](../deployment/logs-loki-grafana.md). In production every line is a JSON object without nested objects:

```json
{"at":"2026-12-30T17:04:11.512Z","level":"info","event":"JOB_FINISHED","job":"send-reminders","seconds":312,"emailsSent":9,"emailsFailed":0,"chaptersFailed":0}
{"at":"2026-12-30T17:20:02.007Z","level":"warn","event":"ACCESS_DENIED","audit":true,"actorId":"…","chapterId":"…","actionId":"…","route":"PUT /api/actions/[id]"}
```

In development (`next dev`) the same events are readable text. The output of Prisma's migrations, the first lines of
Next.js at the start and the scripts in `prisma/` are plain text everywhere.

A script started in the container's terminal writes to that terminal, not to the log. That includes the audit line of
`platform-admin.js`; the other platform admins get an email instead.

## Levels

| Level | Meaning | Examples |
|---|---|---|
| `error` | Something is broken, somebody has to act | `SERVER_ERROR` (unexpected error), `EMAIL_FAILED` (mail server), `REQUEST_FAILED`, `AUTH_ERROR`, `CRON_LOCKED` |
| `warn` | Works, but look at it if it goes on | `EMAIL_FAILED` (address refused), `LOGIN_FAILED`, `ACCESS_DENIED`, `RATE_LIMITED`, `GEOCODING_FAILED`, `CRON_REFUSED`, `JOB_SKIPPED`, `JOB_FINISHED` with failures |
| `info` | Something happened that should happen | audit lines, `JOB_STARTED`, `JOB_FINISHED`, `SIGNUPS_CREATED`, `SIGNUP_WITHDRAWN`, `SERVER_STARTED` |
| `debug` | Only while looking for a problem | `EMAIL_SENT`, made-up login addresses of scanners |

`LOG_LEVEL` is the lowest level that is written. Default: `info`, in development `debug`. A restart is needed after a change.

**The audit log** (`audit()` in `src/lib/audit.ts`, `"audit":true`) says who exported or changed what: logins, accounts,
consent, teams, actions, exports, settings. `LOG_LEVEL` has no effect on it.

## What is not logged

- **Successful requests**, and requests that were refused for ordinary reasons (400, 404).
- **Who takes part in what.** That is a political opinion (Art. 9 GDPR). Signups and withdrawals leave only the chapter and a number.
- **IP addresses**, except for logins, login links and new accounts or passwords, where they show attacks. The privacy
  policy names the logins.
- **Repetitions.** The same error is written at most 5 times a minute, the same limit once. The next line afterwards says
  how many were left out (`suppressed`). Audit lines are never left out.
- **Server Actions.** The app has none, so `src/proxy.ts` answers 405 to everything but reading a page. Otherwise Next.js
  logs an error for each made-up one a scanner sends.

## Personal data and secrets

Pass IDs, counts and names of fields, never names, addresses, phone numbers, links or request bodies. Email addresses
become a pseudonym (`emailPseudonym()`): the same one for the same address, but not readable. As a safety net:

- The type `Details` refuses fields such as `email`, `name` or `token`, and every object.
- `redact()` replaces what looks like an email address, phone number, token, password in a URL or query of a link, in every text.
- `describeError()` never writes the full message of an error: Prisma quotes the arguments of the failed call, the JSON
  parser what it was given. The log has the reason, the code and the frames of the stack.
- In production, `forwardConsole()` sends what Next.js and the libraries write to the console through the same checks (event `CONSOLE`).
- ESLint refuses `console` in `src/`. Login links appear in the console of the dev server only (`showInDevelopment()`).

No pattern recognizes a name, so the first rule is the one that counts.

An error that no route catches leaves two lines: `CONSOLE` with the error, then `REQUEST_FAILED` with the route and the
`digest`, the number Next.js gives the error.

## A new event

- Something changes data, rights or settings, or data leaves the app: `audit()`, with the chapter.
- Unexpected error: `logServerError(route, error, { chapterId, … })`. Never catch one without logging it, unless it is expected.
- A job: `createRunGuard()` logs the start, `logJobFinished()` the end.
- Anything else: `log.info()` or `log.warn()`. If a stranger can trigger it, add `perMinute`.

## Why our own module

Decided in December 2026. The server collects stdout, so the app needs only levels and JSON. Pino or Winston would do
that part, but not the limit on repetitions, the output of Next.js and the rules for errors, which are most of the
module. All calls go through `log.ts`, so a library can replace it later without touching them.
