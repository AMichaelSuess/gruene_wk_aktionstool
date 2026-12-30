# 2. Separation of chapters

**Intent:** Each chapter is a controller of its own under data protection law. One mistake in one query must not show the volunteers of one chapter to another, so three independent safeguards exist, and each of them has to work alone.

## Which chapter a request belongs to

- [ ] Does only the checked `Host` header decide, in every place? Look for code that reads `x-forwarded-host`, `Origin`, a cookie or a parameter to find the chapter (`src/proxy.ts`, `src/lib/chapter-settings.ts`, `src/lib/hosts.ts`).
- [ ] What do an unknown host, a draft, a second domain, another spelling of the host and a missing header get? Does any of them reveal that a chapter exists?
- [ ] `/api/health` and `/api/cron/*` work without a chapter. Is the exemption in the proxy exact, and can another address slip through it?
- [ ] Is an archived chapter closed except for what its sent emails need? Check the two lists in `src/proxy.ts` against pages and routes that were added later.

## First safeguard: the scoped client

- [ ] Does `scopeArgs()` in `src/lib/chapter-db.ts` cover every operation and every way out: nested writes, relation filters, `include` and `select` through accounts, `connect`, a foreign `chapterId`, transactions? What happens with an operation it doesn't know?
- [ ] Is every model with a `chapterId` in `CHAPTER_MODELS`, or left out for a stated reason?
- [ ] For every file in `MAY_USE_UNSCOPED_DATABASE` (`eslint.config.mjs`): does each query on a table with a `chapterId` name the chapter? Is each entry still needed? Do comments switch the rule off anywhere?
- [ ] Do cron jobs, scripts and code that runs `after()` the response use the right chapter for each row, email and link?

## Second safeguard: the database

- [ ] Does every reference between two chapter tables include the `chapterId`, in the schema and in the migrations that were applied? Which constraints would let a row point to another chapter?
- [ ] What does deleting do across the composite keys? Can it empty or remove more than intended?

## Third safeguard: the isolation test

- [ ] Does the test in `src/__tests__/isolation/` call every handler with IDs of the second chapter in every place that takes one, including headers, uploads and lists? Are the entries with `because` still true?
- [ ] Would it notice a leak that is only a number, a different status code or a difference in the error?

## People in several chapters

- [ ] Accounts are shared. Which answers, emails or error texts tell an admin or volunteer that somebody belongs to another chapter? One case is accepted in `docs/implementation/login.md`; are there more?
- [ ] Can an admin of one chapter change, take over, deactivate or delete an account that also belongs to another?
- [ ] Is a session, trusted browser or link of one chapter worthless at the address of another, although all are signed with one secret?
- [ ] What is shared by all chapters in memory (settings cache, limits, queue for addresses, mail connection), and can one chapter read or exhaust it for the others?
- [ ] After a chapter is deleted with `prisma/delete-chapter.ts`: what is left of it, and is anything of another chapter gone?
