# 7. Tests in the browser

**Intent:** Tests in a real browser are the only ones that use the app as people do. They are slow and few, so they must cover the paths that matter and be trusted when they fail.

## Paths

- [ ] Which journeys of volunteers, experts, admins and platform admins run from start to end, and which important one doesn't? Compare with the journeys in `.claude/skills/accessibility-assessment/checklists/01-journeys.md`
- [ ] Which pages are only opened and recorded, never used? What about the map, the filters, the statistics and the embedded form on a foreign page?
- [ ] Is there a check that combines page, database and email, for example change an action and read the mail that arrives? The mail sink accepts only the addresses in `e2e/mailbox.ts`
- [ ] Do browser tests check details that belong in a faster layer?

## Browsers and devices

- [ ] Which browsers does `playwright.config.ts` run? Volunteers mostly use phones: which parts depend on the engine or on touch (dates and times in forms, `<dialog>`, map, share menu, downloads), and has anyone tried them on an iPhone?
- [ ] Would a second browser for the few public journeys be worth its running time?
- [ ] Do the checks of widths run for the pages volunteers use, and in the second theme?

## Robustness

- [ ] Do the tests find elements the way people do, by role and name? Where do they rely on structure or order?
- [ ] Do they wait for something visible, and never just for time or for a quiet network?
- [ ] Every error in the browser console fails a test. How narrow are the exceptions in `allowedErrors`?
- [ ] There are no retries. Is that kept, and what happens to a test that fails now and then?
- [ ] Specs share one database and the limits on requests. Does each one clean up what it changes, and does a single spec pass alone, as described in `CLAUDE.md`?

## Closeness to production

- [ ] The tests run against a production build, but started differently than the image. What can only go wrong in the container: the standalone output, missing files, the start sequence, the proxy in front, HTTPS, secure cookies?
- [ ] The two stand-ins (mail, address search) and the changed environment (`e2e/env.ts`): what do they make impossible to notice?
