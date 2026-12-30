# 3. Login, sessions and trusted browsers

**Intent:** Whoever holds only one of the two proofs, an old session, or a guess must not end up as an expert or admin, and the login must not tell strangers who has an account. The rules and their reasons are in `docs/implementation/login.md`.

## The two steps

- [ ] Is there any request that logs in an expert or admin with the password alone or the link alone? Follow all paths through `authorizeCredentials()`, also with missing, empty, repeated or oddly typed fields.
- [ ] Is what an account needs decided by the database at the last moment (`completeLogin()`), and what if role, password or address change between the first check and that moment?
- [ ] Does `loginMethodOf()` treat somebody who is staff in another chapter, has an open invitation, or is a platform admin the way the documentation says?
- [ ] Can anybody log in without consent, without an active membership, or in an archived chapter?
- [ ] Which routes create a login token? Can one be obtained without access to the mailbox, for example from an answer, a log line or a redirect?

## Guessing and finding out

- [ ] Do answer, status, timing, headers and cookies stay the same for an address with an account, without one, and with an inactive one? Include the trusted browser, the second step and what happens after the response.
- [ ] Do the limits per account, per address and per source stop guessing without letting a stranger lock somebody out? Are they counted before the expensive or revealing work?
- [ ] The counters are in memory and restart with the app (documented). Does that still fit how often it restarts and how many instances run?
- [ ] Is the address of the visitor taken from the right entry of the forwarding header, given the proxies that are really in front?

## Passwords

- [ ] Are all passwords, from every route and script, hashed the same way with a cost that fits today? What happens to very long ones?
- [ ] Are the rules for a new password the same everywhere, and do they reject what an attacker would try first?
- [ ] Does any response, log line or error contain a hash or a password?

## Sessions

- [ ] Does a session end at the promised time however often it is used (`MAX_SESSION_AGE_MS`)?
- [ ] Which changes must end all sessions, and does each of them raise `sessionVersion`? Check a new password, a new address, a change between volunteer and staff, removal, the emergency script.
- [ ] Do session and trust cookies have the right attributes in production, and could a sibling subdomain set or read them?
- [ ] What does logging out leave behind in the browser? Remember shared computers in a campaign office.

## Trusted browsers

- [ ] What exactly does the cookie prove, and can it be made for another account, chapter or purpose with a signature from elsewhere in the app?
- [ ] Is it given only after a full login by link, never to volunteers, and never extended by itself?
- [ ] `mustChangePassword` guards pages, not the API (documented). Is the reason for that still true?
