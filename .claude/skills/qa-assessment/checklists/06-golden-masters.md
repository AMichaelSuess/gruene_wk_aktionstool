# 6. Golden masters

**Intent:** Recorded pages, emails and downloads protect a refactoring very well, as long as somebody reads the difference before accepting it. This set checks that they record the right things and that updating them isn't a reflex.

## What is recorded

- [ ] Compare the lists in `e2e/golden.spec.ts` and `src/__tests__/golden/` with the pages, emails and downloads that exist. What is missing, and what is recorded but no longer reachable?
- [ ] Which states are recorded: empty, with an error, loading failed, full, cancelled, archived chapter, dialogs? Which of them do real people see most?
- [ ] In which theme, with which settings of a chapter and in which language? Where would a mistake show up only in the combination that isn't recorded?
- [ ] An accessibility tree has no colors, sizes or positions. Is it clear to the team that a broken layout passes, and what catches it instead?

## Placeholders

- [ ] `e2e/golden.ts` replaces dates, weekdays, weeks and IDs. Which mistakes disappear with them, such as a wrong day, a link to the wrong action or a date in the wrong format? Is each of those tested elsewhere?
- [ ] Could a replacement pattern match ordinary text by accident?

## Updating

- [ ] Look at the history: do commits that change golden files explain why, and is the change in the files what the message promises? Look for large updates mixed with changes of behavior
- [ ] Can a reviewer read the difference, or is it too long to be read? Emails are recorded with their complete layout
- [ ] Is a mistake that was recorded once visible to anyone? Read a sample as if it were new, and see whether it is right, not only whether it is unchanged
- [ ] Recorded texts of consent and legal pages mean more than the others. Are they protected from a routine update?
- [ ] Do files stay behind when a page or an email is removed?
- [ ] Can a missing recording be created silently in CI, or does the run fail?
