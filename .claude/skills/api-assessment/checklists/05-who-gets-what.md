# 5. Who gets what

**Intent:** each caller sees and changes exactly what the design gives them. This is a check of the design route by route; attacks and their depth belong to the security assessment.

- [ ] Is the access level in `src/__tests__/security/route-access.test.ts` for each handler the one the product wants, not merely the one the code has? Read the list with fresh eyes: does an expert, a volunteer, an admin need this route?
- [ ] Routes that answer differently by role (`staffSession()`, lists of teams, users, districts, actions): is it the poorer view that everyone gets who isn't explicitly named?
- [ ] Which fields does the public view of an action contain, and does a public page use each of them? Compare the list, the single action, the calendar file and the Google link with each other: do they agree on what is public?
- [ ] Is a cancelled, past or full action available through the single routes in a way the list doesn't show it? Is that intended for old links?
- [ ] Experts: do list, single action, signups, exports, statistics and bulk change apply the same rule for "their" actions (`src/lib/action-teams.ts`)? What about actions without a team, and those they created before leaving the team?
- [ ] Do exports and downloads contain more than the page they are started from?
- [ ] Account in several chapters: does an answer to an admin reveal it, except for the exception documented in `CLAUDE.md`?
- [ ] Do routes for platform admins return only what running the platform needs, and nothing about volunteers?
- [ ] Routes that cause cost or emails for others (signup, login link, invitation, new password link, map search): is there a limit or a role in front of each, and does it fit how often a real person needs it?
- [ ] Is anything only hidden in the page, while the route still allows it?
