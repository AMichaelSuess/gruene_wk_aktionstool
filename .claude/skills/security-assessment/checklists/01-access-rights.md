# 1. Who may do what

**Intent:** Nobody gets data or an action only because an endpoint exists, an ID is known or a check was forgotten. Being logged in, or having the right role, must not be mistaken for being allowed to touch this particular row.

## Every handler

- [ ] Does every handler start with a check from `src/lib/require-role.ts` or `platformRoute()`, before it reads the body or the database? For each one without a check: what is the worst a stranger can do with it?
- [ ] Is there a handler nobody needs any more, or one that does more than any page uses?
- [ ] For every ID from path, query or body: which line ties the row to the person who asks? Knowing an ID must never be enough.
- [ ] Do nested addresses check both parts, for example that a signup belongs to the action in the path (`src/app/api/actions/[id]/signups/[signupId]/route.ts`)?
- [ ] Do lists, counts, filters, exports and bulk changes apply the same limit as the single row? Can a filter from the request replace the limit instead of narrowing it?

## Teams

- [ ] Do all paths to actions and signups go through `manageableActionWhere()` or `hasActionAccess()`: list, detail, export, cancellation, statistics, import, category change?
- [ ] What does an expert of another team get for an action, and does that equal what an anonymous visitor gets?
- [ ] Can an expert widen their own reach by assigning teams, by importing, or by becoming the creator of something? Do `keepsOwnTeam()` and `removesForeignTeam()` hold for every way of saving?
- [ ] What does a creator keep after leaving the team, losing the role or leaving the chapter? Is that intended?
- [ ] Which other people does an expert see in `GET /api/users`, and with which fields?

## Roles

- [ ] Do all checks name who is allowed? Search for comparisons that single out a role in order to restrict it, and think through a role this version doesn't know.
- [ ] Which ways lead to a higher role, or into the account of somebody who has one: creating, editing, inviting, changing the address, sending a password link, joining? Who can walk each of them?
- [ ] Only a script on the server makes somebody a platform admin (decided, `src/lib/platform-admins.ts`). Does no request reach `platformAdmin`, and does `MANAGED_IN_CHAPTER` (`src/lib/members.ts`) or a check like it keep these accounts out of every route with which a chapter changes its members?
- [ ] Can the last admin be removed or locked out, by themselves or by two admins at the same time?
- [ ] Platform admins are admins of every chapter (decided, `docs/planning/multi-tenancy.md`). Does `asMember()` in `src/lib/members.ts` give exactly that and no more, does the right end when it should, and can one see in the log what they did in a chapter that isn't theirs?
- [ ] How long do old rights live on in a running session (role, teams, platform admin, deactivation), and which actions would be harmful in that window?

## Own data

- [ ] Do the routes below `/api/me` take identity only from the session and the database, never from the request?
- [ ] "Meine Anmeldungen" follows the address of the account. Can somebody get another person's signups by changing an address, theirs or somebody else's?
- [ ] Which fields does the public view of an action contain, and is it built from a list of allowed fields rather than by removing some?
