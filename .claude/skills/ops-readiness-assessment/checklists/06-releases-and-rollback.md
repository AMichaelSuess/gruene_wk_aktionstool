# 6. Releases, migrations and the way back

**Intent:** A release should be boring. If it goes wrong, the old state keeps running or comes back quickly, and everybody knew beforehand if there is no way back.

## The way to production

- [ ] Can a commit that hasn't passed all checks reach `production`? The Docker build runs only `npm test`; the isolation test and the end-to-end tests run in CI. Is the protection rule from the guide switched on? `[UNVERIFIED]` without access.
- [ ] What happens in each phase if something fails: build, check of the settings, migration, start, health check? For which of them does the old container keep running, and has anybody seen it?
- [ ] Does the check of the settings see every problem that would stop the real start afterwards? By then the migration has already run.
- [ ] How far is `production` behind `main`, and how many releases with steps by hand have piled up? Do the instructions for them still work in this order, or together?
- [ ] Is there a test system, and does it resemble production enough to find problems there?

## Two versions at once

- [ ] While a release starts, the old container still answers with the new schema. Which of the coming migrations break it, for how long, and what do people see?
- [ ] Can a page that was open before the release still send its form afterwards?
- [ ] Do two containers at the same time cause trouble with jobs, limits or settings kept in memory?

## Migrations

- [ ] Which pending migrations rewrite or lock large tables, change IDs or drop something? How long do they take with real data?
- [ ] Do the rehearsals (`npm run db:rehearse-migrations`, a copy on the server) cover the state production is really in, and the jump over several releases?
- [ ] What state is left if a migration fails halfway, and does the next start get stuck? Is there a procedure?
- [ ] Is a fresh backup before a migration a written step, and does somebody check that it is there?

## The way back

- [ ] For each pending release: does the previous image run with the new schema, and from which moment on doesn't it (first volunteer account, second chapter)? Does the guide say so at the right place?
- [ ] Has starting an earlier image been tried once? How many are kept, and for how long?
- [ ] If the only way back is the backup: who decides, until when, and what do they do about signups made since?
- [ ] After a return, which links in emails that were just sent lead nowhere?

## Timing

- [ ] Is there an agreement about when not to release: evenings when the mail jobs run, weekends with actions, the last days before an election?
- [ ] Is somebody available for an hour afterwards, and is the walkthrough after a release short enough to be done each time?
