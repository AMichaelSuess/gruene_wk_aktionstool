# 8. Procedures and emergency access

**Intent:** In trouble, people follow what is written down. It has to be findable, true for the current version, and doable by somebody who didn't write it.

## Are they true?

- [ ] Go through `docs/deployment/coolify-deployment.md` and `docs/configuration.md` against the code: variables, names of pages and buttons, commands, log messages, expected answers. Note everything that no longer exists.
- [ ] Is it obvious which document counts? `docs/DEPLOYMENT.md` and the instructions for finished releases can mislead somebody in a hurry.
- [ ] Do the commands work in the container, which has no `npm`, `npx` or `curl`? Check scripts and paths against the `Dockerfile`.

## Are the likely cases covered?

- [ ] Take these and look for the steps: the site is down; nobody can log in; emails don't arrive; the container doesn't start after a release; the certificate has expired; the disk is full; an expert deleted an action by accident; false signups flood an action; an account was taken over; signups weren't deleted on time.
- [ ] For each: does the text begin with what one sees, and end with how to tell that it is solved?
- [ ] Which of them were carried out at least once? The guide has a checklist after the setup; is it known when it was last used?

## Nobody can log in

- [ ] Does the emergency script work in the current image, with several chapters, and when the app itself doesn't start?
- [ ] What if the account is inactive, was removed, or there is no admin at all any more? Is there a way that doesn't need SQL typed from memory?
- [ ] Does the text say how to make sure that the person asking is the right one?
- [ ] Do the other ways to be locked out have an answer: too many wrong passwords, consent refused, a lost mailbox, an unknown address of the chapter?

## Answering questions

- [ ] Can somebody without database knowledge answer the usual ones: Did the reminder go out? Why did she get no link? Who changed this? Are SQL queries that are needed written down and safe to run?
- [ ] Do experts have a place to look first, and does it match the current app? See `docs/anleitung-wahlkampfexperten.md`.

## Learning

- [ ] After the last failure, was something changed so that it is seen earlier next time? Where is that recorded?
- [ ] Is there a date for the next exercise, and is it before the busy time?
