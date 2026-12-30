# 11. Keeping it that way

**Intent:** A barrier that has been removed comes back with the next change unless something notices. The guards should be few, fail for the right reasons, and suit a team that has little time.

How the tests are run and whether they block a release belongs to `qa-assessment`. Here the question is what they would notice.

## What exists

- [ ] Which rules of `eslint-plugin-jsx-a11y` are switched on through `eslint-config-next` (only a part of the plugin), and which of the findings of this assessment would a further rule have caught? Try it in a throwaway configuration outside of the repository before recommending it, and state the number of new messages
- [ ] What would the recorded accessibility trees notice (a lost label, another heading level), and what would they simply record, because it was wrong from the start?
- [ ] `src/__tests__/layout/` and `src/__tests__/i18n/` check conventions. Does each still cover what it was made for, or are there new components it doesn't know?
- [ ] Which pages, states and dialogs are not recorded at all? Which are recorded in one theme only?
- [ ] Does ESLint's check for hard-coded text cover every attribute that people can see or hear?

## What is missing

- [ ] Would an automatic scan of the most important pages in the existing Playwright run be worth its upkeep? Say which pages, which rules and what to do with old findings. A scan finds only part of the barriers, so don't sell it as proof
- [ ] Could the contrast of the theme tokens be calculated in a test, so that a new theme or a changed color can't fall below the limit unnoticed?
- [ ] Is a check by hand described anywhere (keyboard, zoom, large text, screen reader), short enough that somebody does it before a release with UI changes?

## Responsibility

- [ ] Is it written down which level the project aims for?
- [ ] Has someone qualified clarified which legal duties apply to the website of a chapter, and whether a statement on accessibility is needed? Is the answer the same for every chapter that joins?
- [ ] How can people report a barrier, does the app tell them, and who gets the message?
- [ ] Has anyone from the actual audience, older and without technical routine, ever been watched while signing up? What came of it?
