# 5. Public forms and pages

**Intent:** Everything without a login can be called by a script, a million times, by people who dislike the party. They must not learn who takes part, not use the app against others, and not make it unusable for volunteers. Signing up without a confirmation link is a settled decision (`CLAUDE.md`, "Constraints"): check that its safeguards work, not whether it is right.

## What strangers can find out

- [ ] Does the answer to a signup differ between a new and an existing signup, in text, status, order, timing or number of results? What about an action that is full?
- [ ] Can somebody find out who takes part through counts, remaining places, calendar files, embedded forms or the lookup routes?
- [ ] Can the contact person's address or phone number be collected from public pages, answers or files? What do the public answers contain that no page shows?
- [ ] Do IDs, error codes or old links reveal cancelled, past or not yet public actions?

## What strangers can trigger

- [ ] Which public requests send an email, to whom, and with how much text of the sender's choice? Could the app become a tool for spam or harassment under the name of the chapter?
- [ ] Is there an upper limit for emails to one address, to unknown addresses and in total, and does it apply to signups as well as to logins?
- [ ] How many false signups can one person create before anybody notices, and how fast can an expert remove them?
- [ ] Is the limit for participants safe against parallel requests, and can a stranger block an action by filling it?
- [ ] Does the trap for bots answer in a way that a bot can't distinguish from success?

## What strangers can exhaust

- [ ] Does every public handler have a limit per source, and does it count before the work starts? What happens when its table is full?
- [ ] Do all public handlers that read a body use `readJsonLimited()`? Which don't, and what protects them? The limit at the reverse proxy is documented in `docs/deployment/coolify-deployment.md`.
- [ ] Which public request costs the most in database, CPU or memory? Think of password hashing, lists without an upper limit and rendering pages.
- [ ] Many volunteers can share one address, for example in an office or a mobile network. Would the limits lock them out at an event?

## Forgotten ways in

- [ ] Is every file in `public/` meant to be public?
- [ ] Do pages outside the internal area show anything more to logged-in people than they should, or cache it for the next visitor?
