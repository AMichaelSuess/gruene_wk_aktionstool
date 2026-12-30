# 6. Recurring patterns

**Intent:** Most new code is written by copying a neighbor, by people and by coding agents. So the neighbors should be alike and right, and a pattern that is easy to get wrong should be a function instead of a habit.

## The shape of a route

- [ ] Compare the handlers: access check, rate limit, reading the body, validation, work, errors. Is the order the same, and are differences deliberate?
- [ ] `platformRoute()` in `src/lib/platform-route.ts` wraps the routes for platform admins, the others repeat the steps. Do the two styles have a reason, and which one would a newcomer copy?
- [ ] Which step could be left out of a new handler without a compile error or a failing test?
- [ ] Are errors that the page explains, expected ones and unexpected ones handled the same way in both styles?

## After the response

- [ ] Which work runs in `after()`, and is it documented why it must not run before the answer? Is the same kind of work done before the answer elsewhere, and is that on purpose?
- [ ] What does somebody notice when this work fails?

## Jobs

- [ ] Do all cron routes use the same building blocks from `src/lib/cron-guard.ts` and `src/lib/cron-auth.ts`? Where one doesn't, does its comment say why?
- [ ] Are the jobs safe to run twice, late, or not at all for a day? Does each one decide that for itself, or does the pattern?

## Links in emails

- [ ] The links for login, account, password, unsubscribing and "Konto behalten" each have their own life. Do they share what should be the same (creating, hashing, expiry, using up, looking up without changing anything), and do they differ only where the rules differ?
- [ ] Would a sixth kind of link be built on what exists, or copied from the last one?

## Transactions and locks

- [ ] Where several writes belong together, are they in one transaction? Is there one habit for deciding that?
- [ ] There are locks for accounts (`lockAccount()`) and for single actions (`lockUntilCommit()`). Is it written down which changes need which, and in which order they are taken?

## Weight

- [ ] Which abstractions have a single user and no second one in sight? Do they explain something, or only add a step?
- [ ] Which clever constructions (types derived over several steps, proxies in tests, computed names) would stop the next maintainer? Is the gain worth the explanation, and is the explanation there?
