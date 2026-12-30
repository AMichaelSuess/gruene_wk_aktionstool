# 5. Mocks and the real database

**Intent:** Most route tests replace the database. That is fast, but such a test confirms what its author believed about the database. This set asks where that belief could be wrong without anyone noticing.

## What the mocks hide

- [ ] `setup.ts` replaces the scoped database client, the settings and `after()` for every unit test. What could go wrong in exactly these three, and which other test uses the real ones?
- [ ] The mocks are typed from the Prisma schema, so a renamed field is a compile error. What do types not catch: a wrong filter, a forgotten `include`, an order, a limit, a transaction that isn't one?
- [ ] Do tests check the arguments of the query where the filter is the whole point (team, chapter, time)? Do they do so in a way that still allows a harmless rewrite?
- [ ] `people.ts` imitates tables for accounts and memberships. Does it behave like PostgreSQL where it matters (unique values, cascades, null, upper and lower case), and what checks that?
- [ ] Do mocked answers contain combinations that the real database could never return?
- [ ] Is anything mocked that is itself the thing under test, or that is cheap enough to be used for real?

## The real database

- [ ] The isolation test calls each handler as every role with the IDs of another chapter. Are the rows of the second chapter rich enough that a leak would show: every table, every kind of text, counts too?
- [ ] Does it cover ways out of a chapter other than an ID, for example search terms, numbers of districts, addresses, dates, files?
- [ ] A new table with a `chapterId` has to be added to lists by hand. Which test fails if someone forgets one of them?
- [ ] Constraints and cascades of the database are part of the safety. Is there a test that violates them and expects a refusal?
- [ ] Raw SQL and conditional updates (locking, deletion of inactive accounts, using up a link): is each run against PostgreSQL somewhere?
- [ ] Jobs work without a chapter of their own and with the unscoped client. Do they run on a database with two chapters in any automated test, and in which gate?
