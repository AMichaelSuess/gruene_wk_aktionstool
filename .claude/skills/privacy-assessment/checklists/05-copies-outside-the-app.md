# 5. Copies outside of the app

**Intent:** The app deletes signups after three days, but a list in somebody's download folder stays for years. This set follows data beyond the point where the software can delete it, because there only rules and habits protect it.

## What leaves

- [ ] Which files with personal data can be downloaded: Excel list of signups, Signal text, list of actions with contacts, statistics? Which columns does each one have (`src/lib/excel.ts`), and does its purpose need all of them?
- [ ] How much can one person export at once: one action, all their teams, the whole chapter? Is the large export needed, or just possible?
- [ ] Which emails contain data of volunteers? Look at the daily summary to contact persons, which has names and contact details and stays in their mailbox.
- [ ] To what kind of mailbox do they go: an address of the party, a private one at any provider, one that a family shares? `contactEmail` can be any address. Who notices if it is wrong?
- [ ] If the contact person of an action changes, what does the previous one still have?
- [ ] What gets into calendars: the .ics file in the confirmation, the link to Google Calendar? Does the version in the email contain more than the public one, and is that necessary?

## What happens to it

- [ ] What does the app tell people at the moment they download a list: what it is for, when to delete it, not to pass it on? What does `docs/anleitung-wahlkampfexperten.md` recommend, and does that fit the purpose of the consent and the promised deletion?
- [ ] Is there a rule in the chapter for lists, printouts and Signal groups after an action? Have the experts agreed to confidentiality?
- [ ] The Signal text is made for messages to a group. Do people in such a group see each other's numbers or names, and did the volunteers expect that when they agreed?
- [ ] Is a private phone or computer allowed for this data? If yes, on which conditions?
- [ ] Does the privacy policy tell volunteers that contact persons and experts receive their data in emails and files, and what happens with those?

## Copies for development and support

- [ ] Do copies of the production database exist for rehearsing migrations, staging or finding errors? Who has them, where, and who deletes them when? `docs/deployment/rename-migration.md` and "Database access and backups" in `docs/deployment/coolify-deployment.md` describe when one is made.
- [ ] Can a rehearsal do without real data (`tools/rehearse-migrations.mjs`), and is it done that way?
- [ ] Are signups of real people entered on a staging system, and does that system delete them, too?
