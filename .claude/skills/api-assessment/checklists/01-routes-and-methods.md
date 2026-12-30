# 1. Routes and methods

**Intent:** a developer should be able to guess the address and method of a route, and browsers, link previews and mail scanners must never change anything by opening one.

## Addresses

- [ ] Does each path name a thing (plural, English, the term from `docs/glossary.md`) and the thing below it, with action words only for steps that aren't a plain change of fields, such as `cancel` or `redeem`?
- [ ] Is there one way to name such steps, or do similar ones use a verb in the path here and a field in the body there (compare the status of an action with that of a chapter)?
- [ ] Is the rule for `/api/me/…`, `/api/platform/…` and everything else clear enough that the next route has an obvious place?
- [ ] Are there routes no page, email, embed or scheduled task calls any more? Compare the inventory with the callers.
- [ ] Is anything personal or secret part of an address: an email address, a token, a name in a filter? Addresses end up in logs and histories. Tokens of links belong behind `#` or in a body.

## Methods

- [ ] Does any `GET` handler write, send an email or use something up? Follow it into `src/lib`, and look at what the pages behind links in emails call without a click.
- [ ] Is each `POST` for looking something up there for a reason (a token that must not be in the address), and does it really only read?
- [ ] `PUT` or `PATCH`: what happens to a field the caller leaves out? Does the behavior match the method, and do all callers send what is needed? Check fields that may be empty, such as description, phone, coordinates, teams.
- [ ] Bulk changes such as `PATCH /api/actions`: does the answer say how many rows really changed, and does the page notice when it's fewer than selected?
- [ ] `DELETE`: is it clear from the route what else goes with it (statistics, signups, the account), and does the page say so before?

## Before the handler

- [ ] `src/proxy.ts` answers some requests itself. Are its answers for API paths something the caller can read: unknown host, second domain, archived chapter, wrong origin, database not reachable?
- [ ] What happens to a writing request that arrives at a secondary domain of the chapter, or carries an old ID?
- [ ] Does the list of APIs that stay open in an archived chapter cover everything the links in already sent emails need, and nothing else?
