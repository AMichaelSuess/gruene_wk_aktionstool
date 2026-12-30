# 2. Dependencies

**Intent:** A change should stay where it was made. Cycles, hidden dependencies and files that everything leans on turn small changes into large ones, and code that slips into the browser takes its secrets and its weight along.

## Direction

- [ ] Does `src/lib/` depend on pages, components or routes? `src/lib/api.ts` imports types from the handlers on purpose, so that pages can't drift from them. Is anything else going that way?
- [ ] Are there import cycles? Where one is avoided only by a type import or a file split in two, does the split make sense by itself?
- [ ] Do rules about actions, signups and accounts depend on how emails look, how Excel files are built or which framework sends the response? Could they be tested without them?
- [ ] Do routes depend on each other, by import or by calling each other over HTTP?

## Hubs

- [ ] Take the most imported modules from the inventory. Are they small and stable, or do they change often and for different reasons (`git log --oneline -- <file>`)?
- [ ] Which modules import a large part of `src/lib/`? Is that the job of the module, or a sign that several jobs met there?
- [ ] Does passing `chapter`, `db` and `t` as parameters stay consistent, or do some functions quietly fetch their own? Which callers would be surprised by that, above all jobs that have no request?

## Server and browser

- [ ] What decides that a module in `src/lib/` may be imported by a page: a rule, a comment, or that it happened to work? What would notice an import that pulls the database client, a secret or all languages into the bundle?
- [ ] Some constants have a file of their own so that pages can show them (`src/lib/login-link-config.ts`, `src/lib/account-cleanup-config.ts`). Is this pattern used wherever it is needed?
- [ ] Which types from `@prisma/client` do pages use, and would a change to the schema reach them in a useful way?

## Packages

- [ ] Which packages are used in so many places that replacing or upgrading them would be a project? Is there a good reason to touch them directly there?
- [ ] For each entry under `overrides` in `package.json`: is it known why it is there and when it can go?
- [ ] Which central parts rest on a prerelease or on undocumented behavior of a framework, and does the code that relies on it say so?
