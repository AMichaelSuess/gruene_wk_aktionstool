# 10. Changes to the database

**Intent:** A migration runs once, unattended, on the only real data, while the container starts. Mistakes here can't be taken back by deploying the old version. So they need more than a schema that fits.

## What is checked without data

- [ ] `migrations.test.ts` pins applied migrations and stops statements that lose data unless there is a reason. Are all migrations that have run in production pinned, and who adds the new ones, when?
- [ ] Which ways to lose or damage data don't match its patterns: an update that overwrites, a conversion of a type, a cascade, a new constraint that fails on real rows?
- [ ] Are the reasons in `-- data loss reviewed:` lines true, and could someone else verify them?
- [ ] Does `npm run db:check-migrations` see everything that matters in the schema? Constraints and indexes written by hand in SQL are unknown to `schema.prisma`: what tests that they exist?

## What is checked with data

- [ ] `npm run db:rehearse-migrations` starts from a fixed state of production. Is that still the state production is in, and does the invented data have the awkward rows that real data has?
- [ ] Is the rehearsal part of any automatic run, or does somebody have to think of it? Would it fail if a new migration broke its assumptions?
- [ ] Do the fingerprint queries (`prisma/fingerprint.sql`, `prisma/fingerprint-uuids.sql`) cover every table, including new ones?
- [ ] Is a rehearsal on a copy of the real database described, done before risky releases, and is the copy protected and deleted afterwards?

## During the release

- [ ] What if a migration fails halfway: does the old version keep running, is the database unchanged, and has that ever been tried?
- [ ] For how long do old and new version run at the same time, and does the old one cope with the new schema?
- [ ] Is it known for each larger migration how to go back, and up to which moment that is possible?
- [ ] Can a chapter's settings that were valid before the release stop the new version from starting? Is `prisma/check-settings.ts` tested with incomplete and old data?
