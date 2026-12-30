# 13. Upkeep

**Intent:** Tests are code that somebody has to understand, run and change. If they are slow, cryptic or tied to details, they are skipped or bent until they pass.

## Understanding

- [ ] Does the title of a failing test say which rule was broken, without opening the file?
- [ ] Can one see in a test what matters, or is it buried in preparation? Which preparation is repeated in many files although there are helpers for it?
- [ ] Do comments give the reason for unusual expectations, above all for deliberate decisions, so that nobody "fixes" them?
- [ ] Is the folder `security/` still a useful grouping, or does one find tests there only by searching?

## Changing

- [ ] Take a recent larger refactoring from the history. How many tests had to change although the behavior stayed the same, and why?
- [ ] Does adding a field, a role, a language, a theme or a setting break a sensible number of tests, each with a hint about what to do?
- [ ] Are there skipped tests, commented-out expectations, or a list of known failures?

## Speed

- [ ] How long do `npm run check` and `npm run e2e` take today, and which files take the most? Has it grown noticeably in the history?
- [ ] Is it fast enough to run after every change, as `CLAUDE.md` asks? If not, what do people do instead?
- [ ] What dominates: importing, waiting, the database, the build? Are waiting times in the code shortened in tests?

## Learning from mistakes

- [ ] Take ten recent commits with `fix:`. Does each come with a test that fails without the fix? If not, was there a good reason?
- [ ] Do the same kinds of mistakes come back? What would have caught the last three that reached users or were found late?
- [ ] Were findings from earlier security reports closed with a test?
- [ ] Does the section "Tests" in `CLAUDE.md` still match the reality that this assessment found?
