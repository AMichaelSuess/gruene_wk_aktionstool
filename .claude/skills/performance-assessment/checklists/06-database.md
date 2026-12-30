# 6. Database

**Intent:** queries must stay fast when campaigns and chapters accumulate, and must never use up the connections that all chapters share.

## Queries

- [ ] For each list and each job in the inventory: how many queries does it send, and does the number grow with the rows? Look for `await` with `db.` or `tx.` in loops, and helpers in `src/lib` that query for one row at a time.
- [ ] Which queries load more than they need: whole signups only to count or address them, all columns for a selection list, all rows to add them up in JavaScript?
- [ ] Which ones read all actions or signups that ever existed, although only the coming ones matter?
- [ ] How many queries does the statistics page send at the same time, compared with the connections available?

## Indexes

PostgreSQL doesn't create an index for a foreign key by itself, and every query here also filters by chapter.

- [ ] For the frequent and the regular queries: which index do they use with realistic data? Think of actions by chapter and date, signups by email address, signups by day, the email log by type and time, expired links.
- [ ] Deleting an action, a team, an account or a chapter: does the database have to search whole tables for references?
- [ ] Does the order of the columns in the unique indexes fit the filters?
- [ ] An index is only suggested with the query, its frequency and a plan before and after. With small tables, reading everything is the right plan.

## Connections and locks

- [ ] How many connections can the app open at most, how many does PostgreSQL allow, and what else needs some: migrations, backup, the previous container during a deployment, an SSH tunnel?
- [ ] What happens to requests that get no connection: how long do they wait, and what does the person see?
- [ ] Does any transaction contain waiting for something else, such as an email, a request or a password hash?
- [ ] Signups for the same action wait for each other. How long with many at once, and do signups for other actions stay unaffected?
- [ ] Is there a limit for a query that never ends?

## Growth

- [ ] Which tables grow for good, and which are cleaned up? Do the clean-up jobs keep pace, and are they fast after a long pause?
- [ ] Could a planned migration lock a large table while the app is in use?
