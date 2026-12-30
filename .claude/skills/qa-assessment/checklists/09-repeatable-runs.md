# 9. Same result every time

**Intent:** People stop believing tests that fail for no reason. The result may depend only on the code, never on the machine, the date, the order or yesterday's data.

## Machine and environment

- [ ] Do the tests behave the same on a developer's machine, in CI and in the Docker build? Compare what each has: `.env`, git, database, folders left out by `.dockerignore`, number of cores
- [ ] Tests that depend on something missing in the Docker build: do they fail, or skip parts without a word?
- [ ] Which tests read the environment, and what blanks it (`pinned-env.ts`, `e2e/env.ts`)? Would a new variable be blanked by default?

## Time and chance

- [ ] Which tests use today's date? What happens on 31 December, on 29 February, on the days the clocks change, shortly before midnight, and in years in which fixed dates in the tests lie in the past?
- [ ] Do the time zones of server, database, browser and test process differ on purpose somewhere, so that a mix-up shows?
- [ ] Is anything sorted by the database without a complete order and then compared in order?

## Order and neighbors

- [ ] Do unit tests leave something behind for the next one: environment variables, fake clocks, counters of limits, cached settings?
- [ ] Do tests that run side by side share something: a database, a port, a file, an account?
- [ ] Do two runs at the same time (two checkouts, two agents) disturb each other? Which databases have a fixed name?

## Test data

- [ ] Are the data in seed, E2E fixtures and unit fixtures invented, understandable, and separate enough that a change in one place doesn't break distant tests?
- [ ] Do they contain the awkward cases: several teams, no district, two chapters, former experts, old kinds of IDs, German and English people, accounts without consent?
- [ ] Can a script that empties a database hit the wrong one? Look at the check of names in `e2e/env.ts` and `prisma/check-migrations.ts`, at the seed, and at `prisma/delete-chapter.ts`

## Evidence

- [ ] Run the unit tests three times, once in random order. Look at the last runs of CI: which failures went away by repeating, and was the cause found?
