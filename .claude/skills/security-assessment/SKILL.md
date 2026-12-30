---
name: security-assessment
description: Security audit of the whole app (access rights, separation of chapters and teams, login, links in emails, public forms, embeds, Excel, cron endpoints, server scripts, container). Use before a release that touches one of these, before a new chapter joins, or for a regular check.
---

# Security assessment

Which data or rights can somebody get at, or change, who shouldn't? The most valuable thing here is not a password but a list: who helps which party, where and when, with phone number. A signup shows a political opinion. So the audit looks first at everything that could hand out or alter such data, then at what could take over an account, then at the rest.

Read [docs/assessments/method.md](../../../docs/assessments/method.md) first, it applies in full. Report: `docs/assessments/security/security-assessment-YYYY-MM-DD.md`.

## Borders

| Topic | Belongs to |
|---|---|
| Shape, status codes and consistency of the API | api. Here only: who gets an answer, and what is in it |
| Legal basis, consent, retention, privacy policy | privacy. Here only: whether data is protected against people who shouldn't see it |
| Whether a release, a backup or an alert works | ops-readiness. Here only: whether they open a way in |
| Whether tests are good in general | qa. Here only: whether the tests that guard access can be trusted |
| Slow queries | performance. Here only: whether a stranger can exhaust the server |
| Structure of the code | architecture and clean-code |

A finding that fits two assessments goes where the damage is; the other report only gets a pointer.

## Who might attack

Think in people, not in weaknesses:

- a visitor without an account, who can read the source code: the repository is public
- a political opponent who wants the list of volunteers, or wants to spoil an action with false signups
- a volunteer with an account, or somebody who opens a forwarded email
- an expert who is curious about another team, or was removed from one
- an admin of one chapter who wants to get into another
- the owner of a website that may embed the form, or of a page on a sibling subdomain
- somebody with a former colleague's mailbox, laptop or browser

## Where to look

Facts to verify, not to trust:

- `src/proxy.ts` runs before everything outside of `/_next/`: chapter by host, archived chapters, origin check, page guard, Content Security Policy
- `src/lib/require-role.ts` and `src/lib/roles.ts`: who may call a handler; `src/lib/action-teams.ts`: which actions an expert reaches
- `src/lib/chapter-db.ts`, the composite keys in `prisma/schema.prisma`, `src/__tests__/isolation/`: three safeguards between chapters
- `src/lib/credentials.ts`, `auth.ts`, `members.ts`, `trusted-browser.ts` and the files named `*-link.ts`: login and links
- `src/lib/validators.ts`, `chapter-schema.ts`, `request-body.ts`, `rate-limit.ts`: what gets in, and how often
- `src/lib/email-templates.ts`, `excel.ts`, `calendar.ts`: what goes out
- `prisma/*.ts` that the `Dockerfile` bundles: scripts with full access

## Inventory

Run from the root of the repository. Compare the results with the lists in `src/__tests__/security/route-access.test.ts` and `src/__tests__/isolation/handlers.ts`.

```bash
# Handlers (Auth.js exports its own in api/auth, count them separately)
grep -rnE "^export (async function|const) (GET|POST|PUT|PATCH|DELETE)\b" src/app/api --include=route.ts
# Routes that call no role check: each must be public, or a cron job, on purpose
grep -rLE "require(User|Staff|Admin|PlatformAdmin)|platformRoute" src/app/api --include=route.ts
# Who uses the database without the limit to one chapter, and raw SQL
grep -rlE "lib/db\"|from \"\./db\"" src --include=*.ts --include=*.tsx | grep -v __tests__
grep -rnE "\\\$(queryRaw|executeRaw)" src prisma --include=*.ts
# Requests to other servers, limits, places that could run foreign HTML
grep -rnE "fetch\(.?https?:" src --include=*.ts --include=*.tsx
grep -rnE "createRateLimiter\(|createFailureCounter\(" src --include=*.ts | grep -v __tests__
grep -rnE "dangerouslySetInnerHTML|innerHTML|postMessage" src --include=*.ts --include=*.tsx
npm audit --omit=dev
```

The report states: handlers in total and per access level, public handlers that write, kinds of links in emails, users of the unscoped database, outbound services, server scripts.

## Standards as a lens

OWASP ASVS 5.0 (level 2 for everything with volunteer data), OWASP Top 10 and API Security Top 10, NIST SP 800-63B for the login (`docs/implementation/login.md` says where the app knowingly differs), OWASP Cheat Sheets for CSRF, CSP and file upload. Name the exact requirement in a finding.

## Severity in this domain

| Level | Examples |
|---|---|
| CRITICAL | Somebody without an account reads signups or gets an account of an expert or admin; an admin or expert gets into another chapter's data; a secret is in the repository or the image |
| HIGH | An expert reads signups of a team that isn't theirs; a link does more than its email says; script of a stranger runs in the internal area; one of the safeguards between chapters is not effective |
| MEDIUM | Somebody can find out whether an address has an account or a signup; a missing limit lets a stranger send many emails or occupy the server; a change of rights takes effect too late |
| LOW | A second line of defense is missing where the first one holds |
| INFO | A control that works, or a known decision that still holds |

## Question sets

By weight. If time is short, the first five are the assessment.

1. [Who may do what](checklists/01-access-rights.md)
2. [Separation of chapters](checklists/02-chapter-separation.md)
3. [Login, sessions and trusted browsers](checklists/03-login-and-sessions.md)
4. [Links in emails](checklists/04-email-links.md)
5. [Public forms and pages](checklists/05-public-surface.md)
6. [Requests, validation and database](checklists/06-requests-and-database.md)
7. [Browser: scripts, CSP and embeds](checklists/07-browser-and-embeds.md)
8. [Excel and other files](checklists/08-files-in-and-out.md)
9. [Email content and chapter settings](checklists/09-emails-and-settings.md)
10. [Other servers](checklists/10-outbound-services.md)
11. [Secrets, logs and stored data](checklists/11-secrets-and-logs.md)
12. [Cron endpoints and server scripts](checklists/12-cron-and-scripts.md)
13. [Dependencies, build and container](checklists/13-supply-chain-and-container.md)
14. [Tests that guard access](checklists/14-security-tests.md)

## Special in this report

- Every CRITICAL, HIGH and MEDIUM finding has one more field, **Attack**: who does what, in which order, and what they hold at the end. Without such a story it is LOW at most.
- An access matrix in the appendix: every handler with its access level, how it limits chapter and team, and its limit against abuse.
- Try things out only against a local server with the invented chapters from `prisma/seed.ts`.
- The repository is public. Follow the rule in method.md about open findings before the report is committed.
