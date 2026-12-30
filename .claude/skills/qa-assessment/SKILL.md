---
name: qa-assessment
description: Assess whether the tests would notice if something important broke, and whether anything stops a broken version from reaching volunteers. Covers Vitest, the isolation test on PostgreSQL, golden masters, Playwright, migration checks, types and lint, CI and the Docker build. Use before a large refactoring, after a bug that the tests let through, before a chapter joins, or once a year.
---

# QA assessment

**The question:** if someone breaks something important this afternoon, does a check fail before volunteers notice, and does it say what is wrong?

The number of tests doesn't answer that. A test can run code without checking its result, a mock can agree with the mistake, and a recorded page can be updated without being read. The project leans on its tests more than most: a very small team, often with coding agents, changes large parts at once and relies on `npm run check` to say whether that was fine.

Read `docs/assessments/method.md` first, it applies in full.

## Borders

| Topic | Belongs to |
|---|---|
| Is a rule itself right (who may see what)? | `security-assessment`. Here: would a test notice if the rule were gone |
| Status codes, shapes and errors of single endpoints | `api-assessment`. Here: in which layer they are tested, and how well |
| What a page has to offer for everyone | `accessibility-assessment`. Here: how its guards run |
| Vulnerable or abandoned packages | `security-assessment`; their licenses: `license-assessment`. Here: would an update that changes behavior fail a test |
| Backups, monitoring, the act of deploying | `ops-readiness-assessment`. Here: what has been checked by then |
| Readable code in general | `clean-code-assessment`. Here: the code of the tests |

## Where to look

Check these before relying on them:

- `npm run check` (`tools/check.mjs`) runs type check, lint, unit tests, the migration check and the isolation test at the same time. `npm run e2e` is separate
- Vitest: `src/__tests__/`, configured in `vitest.config.ts`, with the mocks every test gets in `setup.ts`. Helpers: `prisma-mock.ts`, `people.ts`, `response.ts`, `fields.ts`, `action-row.ts`, `chapter-fixtures.ts`, `security/helpers.ts`
- Isolation test on a real database: `src/__tests__/isolation/`, configured in `vitest.isolation.config.ts`
- Golden masters: `src/__tests__/golden/` and `e2e/golden/`
- Playwright: `e2e/`, `playwright.config.ts`. Preparation in `e2e/prepare-db.ts`, stand-ins in `e2e/geocoding-stub.mjs` and `e2e/smtp-sink.ts`
- Migrations: `src/__tests__/db/migrations.test.ts`, `prisma/check-migrations.ts`, `tools/rehearse-migrations.mjs`
- Guards of conventions: `src/__tests__/naming/`, `layout/`, `routing/`, `i18n/`, `security/route-access.test.ts`, `security/isolation-list.test.ts`, and the rules in `eslint.config.mjs`
- Gates: `.github/workflows/ci.yml`, `.github/dependabot.yml`, the `Dockerfile` (`RUN npm test`), section 10 of `docs/deployment/coolify-deployment.md`

The section "Tests" in `CLAUDE.md` describes the intention. Treat it as a claim to verify.

## Inventory

```bash
# Unit test files per area
find src/__tests__ -name '*.test.ts' | sed 's|src/__tests__/||; s|/.*||' | sort | uniq -c

# Modules that no unit test imports by name (a hint only: route tests, the isolation test or Playwright may cover them)
for f in src/lib/*.ts; do n=$(basename "$f" .ts); grep -rqE "lib/$n[\"']" src/__tests__ || echo "$n"; done

# Skipped or focused tests, switched-off rules
grep -rnE '\.(only|skip|todo|fixme)\(|eslint-disable|@ts-(ignore|expect-error)' src e2e prisma

# Waiting for time instead of for a state
grep -rnE 'waitForTimeout|networkidle|setTimeout\(' e2e src/__tests__ --include=*.ts

# Results and durations
npm test
npm run test:isolation
```

`npm test` changes nothing. `npm run test:isolation` needs the local PostgreSQL and creates and removes its own database. `npm run check` also uses a `<name>_shadow` database, and `npm run e2e` resets the one ending in `_e2e`: fine locally, but not while someone else's run is using them, and never with the address of a shared or production database in `.env`. Never pass `-u` or run `npm run naming:baseline` during an assessment.

Coverage isn't installed. If a number would help, measure it in a copy of the repository outside of the working tree and say how. Otherwise report "not measured", which is not the same as zero.

To find out whether a test has teeth, break the code in such a copy (turn a comparison around, remove a check) and run the affected tests. Do this for a handful of critical rules rather than guessing. A finding about a weak test should name the change that got through.

## Standards as a lens

- Test shapes (pyramid, trophy): a question about fit, not a target ratio. Most of the risk here is in route handlers, the database and emails
- ISTQB design techniques: equivalence classes, boundaries, decision tables, state transitions
- Mutation testing as a way of thinking, even without a tool

## Severity in this domain

| Level | Example |
|---|---|
| CRITICAL | A check people rely on doesn't run or can't fail, and it guards personal data or a login |
| HIGH | An important rule (roles, chapters, who gets which email, deletion of data) can be broken without any red test |
| MEDIUM | A failure path or boundary that real use will reach is untested; tests fail at random; a check is run by hand and easily forgotten |
| LOW | Duplicates, slow or unclear tests, a missing helper |

A missing test is no finding by itself. Name the mistake it would catch and who would suffer from it.

## Questions

1. [What is tested where](checklists/01-layers.md)
2. [What must not break](checklists/02-critical-rules.md)
3. [Tests that can fail](checklists/03-tests-that-can-fail.md)
4. [Limits, refusals and odd cases](checklists/04-edge-cases.md)
5. [Mocks and the real database](checklists/05-mocks-and-database.md)
6. [Golden masters](checklists/06-golden-masters.md)
7. [Tests in the browser](checklists/07-browser-tests.md)
8. [Mail, maps and files](checklists/08-outside-services.md)
9. [Same result every time](checklists/09-repeatable-runs.md)
10. [Changes to the database](checklists/10-migrations.md)
11. [Gates before a release](checklists/11-gates.md)
12. [Types, lint and convention tests](checklists/12-static-checks.md)
13. [Upkeep](checklists/13-upkeep.md)

## The report

Three additions to the common structure:

- After the verdict, a map of the gates: each check against the places where it runs (by hand, `npm run check`, CI, Docker build, before the container starts), and whether a failure stops a release.
- The table of critical rules from the second set, with the result for each.
- An appendix with the experiments: what was broken on purpose, and which test noticed.
