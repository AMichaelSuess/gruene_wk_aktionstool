# 5. Work per request

**Intent:** one process answers everybody. Whatever each request does unnecessarily, or does for a long time in one piece, is paid by all others.

## What every request costs

- [ ] Follow a request for a public page and one for the list of actions from `src/proxy.ts` to the answer. List the database queries and the expensive steps, for visitors with and without a session.
- [ ] Is the same thing determined more than once in it: chapter, session, membership, language, texts?
- [ ] Settings of the chapters: is the cache shared by proxy, pages and API as intended? What happens at the moment it expires while many requests arrive, or while the database is slow?
- [ ] Do files from `public/` run through steps they don't need?
- [ ] How long does the server take for the home page once it's warm, and how much of that is rendering?

## Long work in one piece

While JavaScript calculates, nobody else gets an answer. Estimate or measure the duration for each:

- [ ] Reading and writing Excel files at the permitted maximum
- [ ] Hashing passwords with the chosen strength, with several logins at once, for example at the start of a training
- [ ] Building long exports, and answers with a long list
- [ ] Resizing pictures, translating many emails, calculating statistics

## Waiting

- [ ] Which requests wait for something outside (mail server, address search), and what do they hold meanwhile: a connection, a lock, memory?
- [ ] Is work moved behind the answer (`after()`) limited in amount, or can it pile up?
- [ ] How long does the first request after a deployment take? Does the container only count as healthy when the app is ready to answer quickly?
