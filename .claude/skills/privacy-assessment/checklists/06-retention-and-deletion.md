# 6. Retention and deletion

**Intent:** The promise "deleted 72 hours after the action" is the strongest protection this app offers. This set checks that it is kept without exceptions, that everything else has an end as well, and that somebody notices when deleting stops.

## A deadline for everything

- [ ] Does every kind of data in the map have a deadline and something that enforces it? Make a table: data, promised in the policy, implemented where, really happening.
- [ ] Which data has no end? Consider past actions with name, address and phone number of the contact person, accounts of experts and admins who have left, deactivated accounts, invitations nobody accepted, archived chapters.
- [ ] Where a person has to do it by hand, such as going through the user list after a campaign, who does it, and when was it last done?
- [ ] Is each duration a decision with a reason, or a number that happened to be there?

## Signups and email log

- [ ] When exactly does the 72 hours start and end in `src/app/api/cron/cleanup-signups/route.ts`? Consider the time zone, and an action whose date is changed after signups came in.
- [ ] Are all cases covered: cancelled actions, actions without an end time that can be read, signups that arrive late, archived chapters, an error in one chapter or one action?
- [ ] Does the email log end after the days the policy names, for every type of entry?
- [ ] Do expired links lose their email address in time (`LoginToken`, `AccountToken`, `PasswordToken`)?

## Statistics

- [ ] Is what remains in `ActionStatistic` really anonymous? Think of an action with one signup, a small team, and what an expert remembers or has exported.
- [ ] Is the count in the statistics ever combined with data about people elsewhere?
- [ ] If the idea in `docs/planning/participation-statistics.md` was built, does it keep to the limits described there?

## Accounts

- [ ] Follow an unused volunteer account from the last login to the end (`src/lib/account-cleanup.ts`). Do notice, reminder and deletion happen as the policy says, also if an email bounces?
- [ ] Which accounts does the job leave out, and does the policy mention them?
- [ ] After deletion, are entries about the person left in other tables or in the log? Is that necessary and limited?

## Logs and backups

- [ ] The server log contains IP addresses, IDs of accounts and pseudonyms of email addresses. How long do the container platform and the reverse proxy keep it? Does the policy say so? `[UNVERIFIED]` without access to the server.
- [ ] How long are backups kept, who set that, and does the policy mention that deleted data stays in them until then?
- [ ] After restoring a backup, deleted people are back. Does the instruction say that the clean-up jobs have to run, and what to do about accounts deleted on request?

## If the job doesn't run

- [ ] All deletion depends on a scheduler outside of the app. If a task is missing, misconfigured or fails, who finds out, and how soon? The policy is broken from that hour on.
- [ ] Do tests prove the deadlines (`src/__tests__/security/cleanup-signups.test.ts`, `src/__tests__/security/cleanup-accounts.test.ts`), including the cases above?
