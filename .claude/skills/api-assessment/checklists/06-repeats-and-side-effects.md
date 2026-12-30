# 6. Repeats and side effects

**Intent:** people click twice, networks drop, containers restart. Afterwards the data must be right, and volunteers must have received the emails that fit the data, once.

## The same request again

For each writing route: what does the second identical request do, one second later and at the same moment?

- [ ] Signing up: same address again, for the same action, with other contact details? Which data counts, and does the person learn it?
- [ ] Last free place: can several requests, or an expert lowering the number of places, end with more signups than places?
- [ ] Changing or cancelling an action: who gets which emails if the button is pressed twice, or two experts do it in parallel?
- [ ] Changing an action that is already cancelled or over: possible, sensible, and with which emails?
- [ ] Unsubscribing twice, or from the email and in "Meine Anmeldungen" at the same time: harmless, and with a friendly answer?
- [ ] Links that work once (login, password, account): what does someone see who opens or submits it twice, or whose first answer got lost?
- [ ] Import: what happens to rows when the same file is uploaded again after an error or a timeout?

## All or nothing

- [ ] Which handlers write more than once outside of a transaction? For each: what remains if the process ends in between?
- [ ] Is anything decided on a value that was read earlier and may have changed since (status, team, role, count)? What protects it: a transaction, `lockAccount()`, `lockUntilCommit()`, a condition in the update, a unique index, or nothing?
- [ ] Two people editing the same action: does the later one overwrite the earlier change without noticing? Would they find out?

## Emails and other effects

- [ ] Is anything sent before the data is saved?
- [ ] Which emails are sent while the person waits, which in `after()`? What does the person see with many recipients, and what if the browser gives up?
- [ ] What happens to emails not yet sent when the container is replaced during a deployment? Is there a trace, and would anyone notice?
- [ ] One failing recipient in the middle: do the others still get theirs? What if writing to `EmailLog` fails?
- [ ] Does the page know when an email that matters wasn't sent (invitation, password link, cancellation), and what can the expert do then?
- [ ] Do statistics and logs stay right when an action is changed or deleted between these steps?
