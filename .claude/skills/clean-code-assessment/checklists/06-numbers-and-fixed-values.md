# 6. Numbers and fixed values

**Intent:** Deadlines and limits in this app are promises: in the privacy policy, in emails, on pages. A number that is changed in the code but not where it was promised makes the app say something untrue.

## Promises

- [ ] List the periods that people are told: how long links work, when signups and inactive accounts are deleted, when reminders come, how long a browser is trusted, how long the email log is kept. For each: is there one constant, and do pages, emails, message files, legal pages and docs take the number from it or repeat it?
- [ ] Where the number has to be repeated, because it stands in a legal text or in a sentence, does a test or a comment connect the two?
- [ ] Do the tables in `docs/implementation/login.md` match the constants they name?

## Names

- [ ] Can the meaning and the unit of a number be seen where it is used? `60 * 1000` next to "per minute" is clear, a bare `800` in a timer may not be.
- [ ] Limits for requests, sizes and attempts are set in each route. Can somebody see all of them without opening every file, and is the reason known where they differ?
- [ ] Is a number derived from another one written as a calculation, or as a second number that happens to fit?

## Fixed words

- [ ] Are status values, roles, categories, error codes and email types always taken from their type, so that a typo doesn't compile? Look at raw SQL, `localStorage` keys, query parameters and message keys, where the compiler doesn't help.
- [ ] Are names that two places must agree on (cookies, storage keys, header names, parameters in links) written once?
- [ ] Are there names, addresses, cities or websites of a certain chapter in the code outside of tests, the seed and the themes? They belong in the settings.
- [ ] Are times of day and time zones handled by the functions in `src/lib/action-time.ts` and `src/lib/dates.ts`, or is "Berlin" or an offset written elsewhere, too?
