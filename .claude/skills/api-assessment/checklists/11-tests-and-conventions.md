# 11. Tests and conventions

**Intent:** the contract stays right only if a change that breaks it turns a check red, and if the next route is written like the last good one.

## What is pinned

- [ ] Build the matrix from the inventory: for each handler, is there a test for success, for refused input, for a missing row and for its side effect? The access and the isolation test cover who may call, not what the answer is.
- [ ] Rank the gaps by consequence: signup, unsubscribe, change and cancel with their emails first, reading for staff last.
- [ ] Do the tests of parallel requests and unique values run against a real database? Mocks can't show what a lock or an index does.
- [ ] Do tests compare exact status and code, or only "not 200"?
- [ ] Do response types and tests come from the handler (`jsonOf()`), so that a renamed field fails, also in negative checks?
- [ ] Did recent `fix:` commits on routes bring a test that failed before?
- [ ] Do the lists that must be complete (`ACCESS`, `src/__tests__/isolation/handlers.ts`) fail for a missing route? Try it in thought with a new handler, also with an unusual form of export.

## One way to do it

- [ ] Take the two newest routes and two old ones: same order of checks, same reading of the body, same handling of errors, same style of answer? Which differences are deliberate?
- [ ] Is there repeated code around handlers that keeps being copied with small deviations, while `platformRoute()` solves it once?
- [ ] Do pages share the ways to load, send and report an error, or does each component have its own variant? Compare `loadList()`, `useSend` and plain `fetch`.

## Written down

- [ ] Do `CLAUDE.md`, `docs/embedding.md` and `docs/deployment/coolify-deployment.md` describe routes that exist, with the right method and role?
- [ ] Can a new developer find out within minutes how to add a route: where the types, codes, texts and test lists go?
- [ ] Does a comment explain each answer that looks wrong but is intended?
