# 11. Secrets, logs and stored data

**Intent:** Whoever gets a copy of the repository, the image, a log or a backup should be able to do as little as possible with it. The repository is public anyway.

## Secrets

- [ ] Does the repository or its history contain a real secret, address of a server or personal data? Look also at examples, tests, golden masters, screenshots, documentation and old reports.
- [ ] Are the passwords of the seed used anywhere outside of a developer's machine? What keeps somebody from running the seed in production?
- [ ] Does a missing or weak secret stop the start, for every secret the app relies on (`src/lib/config-check.ts`)? Would an example value from `.env.example` be accepted?
- [ ] One secret signs sessions, trusted browsers and "Konto behalten" and is the key for pseudonyms in the log. Are the uses separated from each other, and is the effect of losing or changing it known?
- [ ] Can a secret reach the browser, an error page, the build or the log? Variables named `NEXT_PUBLIC_*` deserve a look.

## Logs

- [ ] Do log lines contain names, addresses, phone numbers, tokens or request bodies? Check all calls of `console.*`, `audit()` and `logServerError()`, errors of Prisma, nodemailer and Auth.js, and unhandled errors.
- [ ] In development, links are printed to the console. Can that ever happen in production?
- [ ] Can text from a request forge a line in the log?
- [ ] After a leak, could one find out from the log who exported or changed what, and when? Which event is missing (`AuditEvent` in `src/lib/audit.ts`)? Does it cover the server scripts?
- [ ] Do the lines for failed logins and denied access help to recognize an attack without revealing the addresses?

## Stored data

- [ ] What could somebody do with a copy of the database: which tokens still work, which hashes can be cracked, who can be recognized?
- [ ] The email log stores addresses and, for withdrawn signups, names. Who can read it, and is it deleted as promised in every chapter?
- [ ] After an account is anonymized or deleted, is it still possible to tell who it was?
- [ ] Are backups and copies for rehearsing migrations protected like production? `[UNVERIFIED]` without access.
