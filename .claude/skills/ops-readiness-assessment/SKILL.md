---
name: ops-readiness-assessment
description: Checks whether the running app can be watched, restored, updated and rolled back by a very small team (alerts, scheduled jobs, email, backups, migrations, domains of chapters, emergency access, runbooks). Use before a campaign starts, before a release with risky migrations, before another chapter joins, or once a quarter.
---

# Operational readiness assessment

If something breaks on the Friday before a campaign weekend: does anybody notice, do they know what to do, and is nothing lost that can't be recovered? This assessment doesn't judge the code but how the app is run: a container and a database on one server with Coolify, looked after by volunteers in their spare time.

Read [docs/assessments/method.md](../../../docs/assessments/method.md) first, it applies in full. Report: `docs/assessments/operations/ops-readiness-assessment-YYYY-MM-DD.md` (the folder is called `operations`, not like the skill).

## What counts here

- Failures that nobody sees are worse than failures that everybody sees. A page that is down gets reported within the hour. Reminders that weren't sent, or signups that weren't deleted, don't.
- A backup counts once it has been restored, a rollback once it has been tried, an alert once it has reached somebody.
- The right size is one server and a few alerts to people who read them. A second server, an on-call rota or a metrics stack is not a sensible fix here. A free check from outside, a line in a task or an hour of practice is.
- Quiet months and busy weeks differ. Judge the busy week.

## Borders

| Topic | Belongs to |
|---|---|
| Whether a script, port or secret can be abused | security. Here only: whether it can be operated, replaced and recovered |
| Which deadlines the law or the privacy policy sets | privacy. Here only: whether the jobs that keep them run, and who notices if not |
| Speed and load of pages and queries | performance. Here only: whether a resource can run out unnoticed |
| Quality of tests and CI | qa. Here only: whether a bad state can reach production |
| Structure and wording of error answers | api |

## Where to look

Facts to verify, not to trust:

- `docs/deployment/coolify-deployment.md` is the guide for setup and operation; `docs/deployment/image-maintenance.md` for images. `docs/DEPLOYMENT.md` describes an older setup and is not valid
- `Dockerfile`: tests and build, then at the start the check of the settings, the migrations, the server
- `src/lib/config-check.ts`, `src/lib/startup.ts`, `src/instrumentation-node.ts`, `prisma/check-settings.ts`: what stops a start
- `src/app/api/health/route.ts`, `src/app/api/cron/`, `src/lib/cron-guard.ts`
- `src/lib/audit.ts`: the lines in the container log, the only record of what happens
- `prisma/migrations/`, `prisma/fingerprint-uuids.sql`, `tools/rehearse-migrations.mjs`
- `.github/workflows/`, `.github/scripts/check-eol.mjs`

Alerts, backups, DNS, tasks and limits of the server are not in the repository. A guide shows what was intended, not what is set. Such findings are `[UNVERIFIED]` and name the place in Coolify, at the DNS provider or on GitHub where a person can look in a minute. Collect all of them in one list for the maintainer.

## Inventory

```bash
# Jobs in the code and in the guide: do they match?
ls src/app/api/cron
grep -n "api/cron/" docs/deployment/coolify-deployment.md .env.example
# What the start checks, and variables the code reads. Those read by a computed name are
# listed in src/lib/platform-config.ts and src/lib/chapter-import.ts
grep -rnE "is missing|too short|shorter than" src/lib/config-check.ts src/lib/platform-config.ts src/lib/startup.ts
grep -rhoE "(process\.)?env\.[A-Z][A-Z_]+" src/lib src/app prisma --include=*.ts | sed 's/.*env\.//' | sort -u
# State that lives in the memory of the process
grep -rnE "createRateLimiter\(|createFailureCounter\(|createRunGuard\(|globalThis" src --include=*.ts | grep -v __tests__
# Migrations not yet released, and scripts in the image
git diff --name-only production main -- prisma/migrations
grep -n "esbuild" Dockerfile
# Procedures in the guide
grep -nE "^#{2,3} " docs/deployment/*.md
```

The report states: jobs, alerts that are known to reach somebody, backups and the date of the last restore, outside services, procedures and which of them have been tried, unreleased migrations.

## Standards as a lens

The production readiness review and the four golden signals from Google's SRE books, the twelve-factor app (config, logs, disposability, parity), the USE method for resources, the 3-2-1 rule for backups, Art. 32 GDPR (restoring access to personal data in time). Take the question behind them, not their size.

## Severity in this domain

| Level | Examples |
|---|---|
| CRITICAL | Data would be lost for good or can't be restored; the next release or start would damage the database; nobody could get back in |
| HIGH | Reminders, login emails or the deletion of signups can stop for days without anybody noticing; a release can't be undone and nobody knows; only one person holds an access everything depends on |
| MEDIUM | A failure is noticed but takes hours longer than needed; a procedure is outdated or was never tried; a resource fills up slowly without a warning |
| LOW | A procedure or alert could be clearer |
| INFO | Something that works well, or a limit that was accepted knowingly |

Weigh by the calendar: what can wait in summer can be HIGH two weeks before an election.

## Question sets

First whether problems are seen, then whether they can be repaired, then whether changes are safe.

1. [Noticing that something is wrong](checklists/01-noticing.md)
2. [Scheduled jobs](checklists/02-scheduled-jobs.md)
3. [When something else is down](checklists/03-dependencies-down.md)
4. [Backup and restore](checklists/04-backup-and-restore.md)
5. [Losing the server or a person](checklists/05-losing-server-or-person.md)
6. [Releases, migrations and the way back](checklists/06-releases-and-rollback.md)
7. [Running several chapters](checklists/07-several-chapters.md)
8. [Procedures and emergency access](checklists/08-procedures.md)
9. [Limits of one container](checklists/09-limits.md)
10. [Settings, secrets and upkeep](checklists/10-settings-and-upkeep.md)

## Special in this report

- For an alert, give its complete definition: what is checked, from where, how often, who gets it. For a missing procedure, write the steps, not "document this".
- The proof of a fix is an exercise: stop the mail catcher, restore a backup into an empty database, start the previous image locally. Say who can do it and how long it takes.
- One table in the appendix: "What fails, who notices, how, after how long", with one row per job, outside service and resource.
- Nothing here is tried out on the live server during the assessment. Exercises are suggestions for the maintainer.
