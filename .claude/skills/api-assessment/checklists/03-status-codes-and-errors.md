# 3. Status codes and errors

**Intent:** when something fails, the page must know what happened and what the person can do now. A mistake of the caller must not look like a broken server, and a failure must never look like success.

## Every way out

- [ ] Does each handler end in a readable error whatever fails: the role check, `currentDb()`, reading the body, the database, building a file? Look for awaits outside of the `try`, and for handlers without one.
- [ ] Body that is no JSON, an empty body, a list instead of an object: does every route that reads a body answer 400, or do some answer 500 and log an error?
- [ ] Row deleted between reading and writing, a value that is already taken, a reference that no longer exists: are they caught by what the database reports (`src/lib/prisma-errors.ts`), or by comparing the text of a message?
- [ ] Do errors that come from outside of the handlers (reverse proxy, size limit, Next.js itself) reach the page as something it survives, although they aren't JSON?
- [ ] Does any route answer 200 for something that failed? Judge the deliberate cases by their reason: the bot trap of the signup, the uniform answer for login links.

## Same situation, same answer

Build a small table from the inventory: situation, routes, status, code.

- [ ] Not logged in, wrong role, wrong team, other chapter: does each situation have one status across routes? Compare `requireStaff()` and `requireAdmin()`.
- [ ] "Already exists", "still in use", "no longer possible": do they share a status?
- [ ] Unknown ID and ID that is no UUID: both 404, also in routes that write?
- [ ] Is each invalid link (login, password, account, unsubscribe) distinguishable for the page as far as the person needs it, without revealing more than intended?

## From code to text

- [ ] Can the page tell the cases apart in which the person should act differently: try again later, ask an admin, choose something else, reload?
- [ ] Do codes exist that no route sends any more, and routes that send a general code for something specific?
- [ ] Validation errors: does `field` match the name the form uses, also for nested fields and lists, so that the message appears at the right input?
- [ ] 429: do pages explain it, and do lists loaded in the background survive it?
- [ ] Do responses or `serverError` lines contain texts from Prisma, file paths or input of the person?
