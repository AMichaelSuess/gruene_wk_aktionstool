# 9. Other programs, one codebase

**Intent:** Besides the web app, there are scripts for setup and emergencies, checks, migrations and jobs. They are used rarely and under pressure, so they must follow the same rules as the app and must still run when they are needed.

## Scripts in the container

- [ ] The `Dockerfile` bundles some of the scripts in `prisma/`. Is it clear which ones run in production, which only on a developer's machine, and which must never run on real data? What stops the wrong one?
- [ ] The scripts import from `src/lib/`. Do they reuse the rules of the app (creating a login link, deleting a chapter, granting rights), or have they grown their own version?
- [ ] Code in `src/lib/` that scripts use has no request, no Next.js and a different bundler. What would tell somebody that a new import breaks a script in the container? When would it be noticed?
- [ ] Do changes made by a script leave the same traces (audit log, ended sessions, cleared caches) as changes made in the app?

## Tools and tests

- [ ] `tools/` and `prisma/` both hold helpers for developers. Is the difference clear?
- [ ] The app must not depend on test code. Is there an import in that direction? The E2E tests use modules from `src/`: do they reuse fixtures, or also the logic they are meant to check?
- [ ] Are the type check, the linter and the guard tests applied to `prisma/`, `tools/`, `e2e/` and `.github/scripts/` as well? Where not, is that a decision?

## One process

- [ ] Rate limits, the guard against parallel jobs, the settings cache and the queue for address searches live in the memory of one process. Which of these would be wrong, not just less exact, with a second one? Is the assumption written where somebody would read it before scaling?
- [ ] What is lost at a restart in the middle of the day, and is that acceptable each time?
- [ ] The proxy, the pages and the routes are separate bundles in one process. Does shared state rely on being shared where it isn't?

## Migrations

- [ ] Can the previous version of the app run on the new schema for as long as a deployment takes, and after a rollback? Is it decided when this is needed?
- [ ] Does logic exist twice, in SQL and in TypeScript, such as the calculation of new IDs? What proves that both agree, and for how long are both needed?
