# 7. Running several chapters

**Intent:** One mistake now hits several organizations at once, and each has its own address, admins and deadlines. Adding, closing or deleting a chapter must work by the book and never disturb the others.

## A new chapter or address

- [ ] Follow "Adding a chapter or an address" in the guide step by step against the code. Is the order right, does each step still exist in the app, and does each tell how to see that it worked?
- [ ] Can the request size limit, the certificate or the health check of the existing addresses get lost when a domain is added in Coolify?
- [ ] What happens if the address is active in the app but not yet in DNS, or the other way round? Do emails go out with links that lead nowhere?
- [ ] Has it been tried on a server, with a real second domain and real emails?
- [ ] Are the organizational conditions in `docs/planning/multi-tenancy.md` met, and does anything keep somebody from going live without them?

## Every day

- [ ] Can the maintainer see at a glance for which chapter something fails: in the log, in the answers of the jobs, in an alert? IDs alone don't help at night.
- [ ] Do the chapters depend on each other by accident: one mailbox and its limit, one queue for addresses, mail jobs one after the other, one settings load?
- [ ] Who may a chapter's admins turn to, and does the app or an email tell them?
- [ ] Which wishes of a chapter need the server, a restart or the maintainer? Will that still be fine with five chapters?
- [ ] A setting is wrong, for example a wrong city or website. Can the platform admin correct it, and could the previous value be found?

## Closing and deleting

- [ ] An archived chapter still has to delete signups on time and let people unsubscribe. Does everything it needs stay in place: domain, certificate, jobs, mailbox?
- [ ] For how long do its links have to work, and who is responsible for the domain until then? What if the chapter gives it up earlier?
- [ ] Was archiving, opening again and deleting tried with the invented chapter? `dist/delete-chapter.js` asks for a backup first: does the guide say how long to keep it?
- [ ] Can a chapter get its data when it leaves? This was left out for now; is the condition for building it met?
- [ ] After deleting, which copies remain in backups and logs, and until when?

## Operator

- [ ] Do the variables, the privacy pages and the contracts name the same operator, hosting provider and email provider? Is it clear who changes them all when one of them changes?
