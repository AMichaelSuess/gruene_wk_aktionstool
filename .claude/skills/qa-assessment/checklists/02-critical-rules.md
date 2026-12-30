# 2. What must not break

**Intent:** Effort belongs where a mistake hurts people. This set starts from the harm, not from the files, and asks for each rule whether a test would turn red if it were broken.

Make a table: rule, harm, test that guards it, layer, and whether it covers the refusal as well as the normal case. Add rules you find in the code. Try to break at least five of them (see `SKILL.md`).

## People's data

- [ ] Signups, contact details and accounts are visible only to those entitled: per role, per team, per chapter, and in the public variant of an answer
- [ ] An answer doesn't reveal whether an address has an account or a signup
- [ ] Clean-up jobs delete what they must, at the right time, and nothing else: signups after an action, inactive accounts, expired links
- [ ] Deleting an account, a membership, a signup or a chapter leaves nothing behind that should be gone, and keeps what should stay

## Getting in

- [ ] The steps of the login per role, links that are used up, expired or belong to another chapter, the end of sessions after a change of password, address or role
- [ ] Nobody logs in without consent, and the version stored is the one that was shown
- [ ] Limits on attempts and on emails sent

## The campaign itself

- [ ] A signup is saved once, counts at once, and never exceeds the number of places, even when two people are equally fast
- [ ] The right people get the right email, once: confirmation, change, cancellation, reminder, daily summary. Nobody gets one from another chapter
- [ ] The unsubscribe link in every email works, for old emails too, and only after a click
- [ ] Date and time of an action are the same on the page, in the email, in the calendar file and in the export
- [ ] An import creates exactly the actions that the preview showed

## Several chapters

- [ ] States of a chapter (draft, live, archived): is each page and API that stays open or closes covered?
- [ ] Settings of one chapter never show up in another, in pages, emails, legal texts or the cache

## Reading the table

- [ ] Which rows have no test, or only one that runs in a single layer? Order them by harm
- [ ] Which of these rules lives in a module that turned up in the inventory as not imported by any test, and what covers it then?
