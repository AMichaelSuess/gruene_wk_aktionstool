---
name: api-assessment
description: Assesses the HTTP API under src/app/api as a contract with its callers - routes, response types, errors, input, repeated requests, emails sent by a request, cron endpoints, old links and open tabs. Use for a review of the API, after adding or changing several routes, or before a release that changes what routes send.
---

# API assessment

Question: **does every caller get the right answer, also when something goes wrong, is sent twice, or comes from an old page or link?**

The callers are our own pages, the signup form embedded in other websites, links in emails and calendar entries, and the scheduled tasks. Nobody outside of the project programs against this API. So the measure is not whether it looks like a public REST API, but whether a volunteer, an expert or a scheduled task is left with a wrong, missing or misleading result.

Read [docs/assessments/method.md](../../../docs/assessments/method.md) first; it applies in full. The report goes to `docs/assessments/api/api-assessment-YYYY-MM-DD.md`.

## Borders

| Topic | Assessment |
|---|---|
| Attacks, secrets, login, headers, isolation of chapters as a defense | security. Here only: does each route have the access level and the view of the data that was meant? |
| Which personal data is stored, for how long, on which legal basis | privacy. Here: fields in a response that no page needs |
| Slow queries, size of lists, load, length of mail batches | performance. Here: what the caller gets when it takes too long |
| Wording and display of errors for people | accessibility. Here: does the page get what it needs to say the right thing? |
| Quality of the tests in general | qa. Here: is the contract pinned by a test? |
| Structure of modules, layers | architecture; readability: clean-code |
| Setup and monitoring of scheduled tasks, backups, deployment | ops-readiness |

A finding on a border is reported once, where its fix belongs, with a pointer in the other report.

## Where to look

Verify these facts first; the code wins.

- `src/app/api/**/route.ts`: the handlers. `src/proxy.ts` runs before them: unknown hosts, second domains, archived chapters, old IDs, origin of writing requests.
- `src/lib/require-role.ts` (who may call), `src/lib/chapter-db.ts` (whose data), `src/lib/validators.ts` (what may come in), `src/lib/request-body.ts` (how much may come in)
- `src/lib/api.ts` (response types derived from the handlers), `src/lib/api-errors.ts`, `src/lib/api-response.ts`, `src/lib/error-text.ts` (codes, status, text on the page)
- `src/lib/platform-route.ts`: the shared frame of the routes for platform admins; other routes have their own `try/catch`
- `src/lib/email.ts`, `src/lib/geocoding.ts`, `src/lib/cron-guard.ts`: what a request sets off elsewhere
- Callers: `src/app/[locale]/`, `src/components/`, `src/lib/email-templates.ts`, `docs/embedding.md`, the scheduled tasks in `docs/deployment/coolify-deployment.md`

## Inventory

One row per handler: method and path, access level, input schema, success status and type, error codes, side effects (email, geocoding, log), callers. It is the backbone of the assessment and the appendix of the report.

```bash
# Every handler, without the login routes of Auth.js
grep -rnoE "export (async function|const) (GET|POST|PUT|PATCH|DELETE)\b" src/app/api --include=route.ts

# The intended access level of each (table ACCESS)
sed -n '/const ACCESS/,/^};/p' src/__tests__/security/route-access.test.ts

# Every error code with its status; the routes for platform admins use Refusal
grep -rnoE '(apiError|Refusal)\("[a-zA-Z]+", [0-9]+' src/app/api src/lib

# Routes without any catch, and how each route reads a body
grep -rL "catch" src/app/api --include=route.ts
grep -rnE "readJsonLimited\(|req\.json\(\)|formData\(\)" src/app/api

# Work that goes on after the answer, and emails a request waits for
grep -rnE "\bafter\(|await sendEmail\(" src/app/api src/lib

# Calls from pages
grep -rnE "fetch\(|loadList" src/app/\[locale\] src/components
```

To see real answers, read the tests, or call a local dev server with its seeded data. Never call production, and never the real map search.

## Standards as a lens

RFC 9110 for methods and status codes, RFC 9111 for caching, RFC 5545 for calendar files, RFC 6266 for file names of downloads. OWASP API Security Top 10 only as a reminder for checklist 5. The error format of this project is `{ error, code, issues }`; that it isn't RFC 9457 is no finding.

## Decisions to check, not to reopen

- No versions, no published description of the API: nobody outside uses it. This holds until someone does.
- The answer to a signup and to a request for a login link doesn't reveal what is known about an address (`src/app/api/signups/route.ts`, `docs/implementation/login.md`).
- Signups count at once, without a confirmation link (`CLAUDE.md`, "Constraints").
- An own signup that isn't there and one of somebody else get the same 404.
- Rate limits are kept in memory, for one container (`src/lib/rate-limit.ts`).
- `error` is English and for developers; pages show their own text for the `code`.

## Severity

| Level | In this domain |
|---|---|
| CRITICAL | Wrong or somebody else's data is sent or stored; a signup or cancellation is lost while the page reports success |
| HIGH | A normal repeat, retry or crash leaves data and emails contradicting each other; a link in sent emails stops working; a public route sends contact details no page shows |
| MEDIUM | A foreseeable mistake ends in a 500 or a meaningless message; the same situation gets different answers depending on the route; a response type that doesn't match what is sent |
| LOW | An inconsistent name or status without consequence for a caller |

## Checklists

1. [Routes and methods](checklists/01-routes-and-methods.md)
2. [Responses and their types](checklists/02-responses-and-types.md)
3. [Status codes and errors](checklists/03-status-codes-and-errors.md)
4. [Input](checklists/04-input.md)
5. [Who gets what](checklists/05-who-gets-what.md)
6. [Repeats and side effects](checklists/06-repeats-and-side-effects.md)
7. [Services the API calls](checklists/07-services-the-api-calls.md)
8. [Cron, health and logs](checklists/08-cron-health-and-logs.md)
9. [Old links and open tabs](checklists/09-old-links-and-open-tabs.md)
10. [Uploads and downloads](checklists/10-uploads-and-downloads.md)
11. [Tests and conventions](checklists/11-tests-and-conventions.md)

## About the report

- Because all callers are in this repository, the default fix for an inconsistency is to change the route and its callers in one commit, not to document it. Exceptions are addresses that are already in emails, calendars, QR codes and websites.
- Each finding names every caller that has to change with it, or says which search found none.
