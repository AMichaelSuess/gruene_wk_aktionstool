# 9. Old links and open tabs

**Intent:** emails, calendar entries, QR codes, printed flyers and embedded forms can't be updated, and a page opened before a deployment keeps running. All of them must keep working or say clearly what to do.

## Addresses outside of our control

Collect them first: links in `src/lib/email-templates.ts`, the calendar file and the Google link, shared links with chosen actions, embed codes (`docs/embedding.md`), downloads, the domain itself.

- [ ] Do links work in the form they had in earlier releases: without a language, with an old ID, with German names of filters, at a former domain? Which tests hold each of them?
- [ ] How long can each kind of link still be in use, and does the code or a document say when its compatibility may go?
- [ ] Do redirects keep the query, and are permanent ones only used for what never changes back? Browsers remember them.
- [ ] What does someone see who opens a link to an action that is over, cancelled or deleted, or of an archived chapter? In the embedded form, too?
- [ ] Calendar entries: does importing the file again replace the old entry, also after a change of the domain? Do calendar apps recognize that something changed or was cancelled?
- [ ] Is the message the embedded form sends to the surrounding page (`grn-actions-resize`) treated as a contract with websites we can't change?

## Pages from before the deployment

- [ ] From `git log` on `src/app/api` and `src/lib/validators.ts`: which recent releases removed or renamed something a page sends or reads? What happened in a tab that was open at the time, in particular in a half-filled signup form?
- [ ] New required field, new enum value, new error code: does the old page survive it?
- [ ] Do JavaScript files loaded later (the map, another page) still exist after the deployment? What does the person see if not?
- [ ] Sessions and values stored in the browser: is there a rule for old formats (`token` in `src/lib/auth.ts`, filters on the action list, trusted browsers)?
- [ ] While the new container starts, does the old one still answer against the changed database? Is that considered when a migration is written?

## Growing up

- [ ] Has a first consumer outside of the project appeared, such as a website of a chapter that reads the list of actions? Then the decision for "no versions, no description" needs a new look.
- [ ] Is compatibility code that has served its time marked, so that somebody dares to remove it?
