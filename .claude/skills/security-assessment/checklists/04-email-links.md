# 4. Links in emails

**Intent:** An email gets forwarded, scanned, printed and found years later. Each link may do exactly what its email says, for the person it was sent to, as long as it is meant to work, and nothing else.

There are several families: login, account from a confirmation, password, "Konto behalten", unsubscribing, and plain links to pages. List them from the code first, with table or signature, lifetime, number of uses and effect.

## Each family

- [ ] Is the token random enough, and is only its hash stored? Where it is stored readable, what could somebody with a copy of the database do with it, and is that proportionate?
- [ ] Are expiry, chapter and purpose part of the same query that uses the token up, so that two parallel requests can't both win?
- [ ] What ends the link early (a newer one, a changed address or password, a change of role, deactivation, an archived chapter), and does this really happen?
- [ ] Is there a limit against trying out tokens, and does a wrong, expired and used one get the same answer?

## No link does another's job

- [ ] Can a token of one family be redeemed at the endpoint of another? Check tables, prefixes of signatures and the shared `hashToken()`.
- [ ] Can the link from a confirmation, which lives longest among those for accounts, ever open or change an existing account?
- [ ] Can a password link be turned against somebody who was demoted, removed or invited elsewhere in the meantime?
- [ ] Links signed with the session secret instead of a table: what makes them invalid?

## Forwarding, scanners, traces

- [ ] Does opening any link, also with a program that loads the page and runs scripts, change something without a click?
- [ ] Which data does the page behind a link show before the click? Assume a stranger got the email.
- [ ] Where can a token end up on its way: server log, proxy log, `Referer`, browser history, cookies of Auth.js, error messages, the email log? Tokens in the part after `#` stay in the browser; which links carry theirs elsewhere?
- [ ] Are links always built from `chapter.origin`, never from something in the request?
- [ ] Are links with an address in them (`/my-signups`) harmless if somebody edits the address or guesses one?

## Somebody else's mailbox

- [ ] Signups need no confirmation (deliberate). What can the person who typed a foreign address learn or trigger afterwards, and what can the owner of the mailbox do about it?
- [ ] "Konto anlegen" fills in details from the latest signup with this address. Can a stranger use that to plant or harvest data?
