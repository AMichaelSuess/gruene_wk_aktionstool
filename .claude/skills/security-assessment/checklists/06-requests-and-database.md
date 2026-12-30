# 6. Requests, validation and database

**Intent:** Nothing from a request reaches the database, a filter, a redirect or a header unless it has the expected shape, and no other website can make a logged-in browser send one.

## Validation

- [ ] Does every handler that reads a body, a query or form data parse it with a schema from `src/lib/validators.ts` before use? Search for values used right after `req.json()` or from `searchParams`.
- [ ] Do texts, lists and numbers have an upper limit, also those only staff can send?
- [ ] Can a request set a field that the form doesn't offer (role, creator, chapter, status, consent, times)? Look for objects that are spread into `data`.
- [ ] Are the rules the same for form, Excel import and API, so that no way in is weaker?
- [ ] Do dates, times and addresses with unusual characters, line breaks or invisible characters cause trouble further down (email header, Excel, calendar, log)?

## Database

- [ ] Is raw SQL always built with parameters? Look at every `$queryRaw`, `$executeRaw` and `…Unsafe`, scripts included.
- [ ] Can a value from a request become an object in a Prisma filter and change its meaning?
- [ ] Do check and write belong together where it matters (uniqueness, places, last admin, redeeming a token)? Name the constraint, lock or condition that decides.
- [ ] Which rights does the database user of the app have, and does it need them? `[UNVERIFIED]` without access to the server.
- [ ] Do answers select their fields, so that a new column in `prisma/schema.prisma` doesn't appear in them by itself?

## Requests from other websites

- [ ] Does `isCrossOriginWrite()` in `src/lib/same-origin.ts` see every request that changes something? Which clients send no `Origin`, and what protects those routes instead?
- [ ] Does any `GET` change data?
- [ ] What can the owner of an allowed embedding website, or of a sibling subdomain, make a logged-in browser do?
- [ ] Is there any header that allows other origins to read answers?

## Redirects and errors

- [ ] Is every redirect target built from the path or from `chapter.origin`? Try paths with `//`, backslashes and encoded characters against `src/proxy.ts`.
- [ ] Do error answers contain only a code and its fixed text, never a message of Prisma, a stack trace or the value that was sent?
- [ ] Do 401, 403 and 404 together reveal which IDs exist?
