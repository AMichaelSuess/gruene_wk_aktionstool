# 9. Email content and chapter settings

**Intent:** Emails go out in the name of the party, and volunteers trust them. Text from a form, or a value from the settings, must not become a foreign link, a second recipient or markup, and one chapter must never speak in the name of another.

## Emails

- [ ] Does every value from a form, an import or the settings pass `escapeHtml()` in `src/lib/email-templates.ts`, also inside attributes and in texts built from `messages/*.json`?
- [ ] Are links that contain data (`mailto:`, `tel:`, calendar, unsubscribing) encoded for their place in the address?
- [ ] `htmlToText()` turns entities back into characters. Can the text version contain a link or line that the HTML version doesn't show?
- [ ] Can a line break or comma in a name, subject or address add a header or a recipient? Check what nodemailer gets for `from`, `to`, `replyTo` and attachments.
- [ ] Can a title or a name be used to write a convincing phishing text in a real email of the chapter?
- [ ] Who receives which personal data? Check the daily summary above all: the recipient is a free text address that nobody has confirmed.
- [ ] Which emails warn the owner of an account (new password, new address, new role), and is there a change that should but doesn't?
- [ ] Do sender, reply address, name and links always belong to the chapter the email is about, also from cron jobs and for people in several chapters?

## Settings

- [ ] For every setting: where does it end up (link, email, header, policy, request to another server, legal page), and does its rule in `src/lib/chapter-schema.ts` fit that place?
- [ ] Are the same rules applied to every way in: page, first import from the environment, platform defaults, draft of a new chapter?
- [ ] What could somebody with a stolen session of a platform admin do with the settings and addresses alone? Which of it would be noticed?
- [ ] Can a chapter claim an address that belongs to another one, or that points somewhere else? What happens with links in sent emails when an address is given up and somebody else registers it?
- [ ] Is every change in the audit log, without values that are personal data?
- [ ] Which values come from the environment only for a security reason, and is that reason written down next to them?
