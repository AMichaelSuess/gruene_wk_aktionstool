# 4. Limits, refusals and odd cases

**Intent:** Mistakes collect at the borders: the last free place, midnight, an empty list, the second click. Ordinary examples don't get there.

## Borders of values

- [ ] Do the schemas in `src/lib/validators.ts` have tests at the limit and just beyond it, for texts, lists, numbers and uploads?
- [ ] Capacity: last place, over-full after the limit was lowered, no limit at all, several actions in one request of which one is full
- [ ] Names with one letter, apostrophes, emojis or only one part; addresses with capitals and umlauts; very long titles

## Time

- [ ] Actions are stored as midnight UTC and happen in Berlin. Are the hours around midnight, both changes of the clocks, the turn of the year and week 53 covered where days are calculated?
- [ ] Deadlines (links, reminders, clean-up after 72 hours, notices to inactive accounts): is the moment just before and just after each tested?
- [ ] What happens when a job runs twice, runs late or was down for a day?

## Refusals and failures

- [ ] For each way a request can be refused, is there one test per class: no login, wrong role, wrong team, wrong chapter, wrong state, wrong input, too often?
- [ ] What does the code do when the database fails in the middle, a mail server refuses, the address search is silent, or a response arrives after the page has moved on? Which of these is tested?
- [ ] Two at once: same signup twice, same link in two tabs, two admins on one account. Which races are tested on a real database, and can a mock show them at all?

## Combinations

- [ ] Where rules multiply (role × membership in several chapters × platform admin; signup state × action state × chapter state; source of the language of an email), is there a table in a test, or a single path?
- [ ] State changes: is each forbidden one tested, such as a cancelled action that is edited, or an archived chapter that sends mail?
- [ ] Does each list have a test for none, one and many, also in its text?
