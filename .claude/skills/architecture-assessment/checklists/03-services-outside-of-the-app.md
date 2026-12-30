# 3. Services outside of the app

**Intent:** Mail server, address search, map tiles and the login library belong to others and will change, fail or be replaced. That should cost one file, not a search through the app, and the tests should never need the real thing.

## One way in and out

- [ ] For each service (SMTP, Nominatim, map tiles, Google Calendar, Auth.js, PostgreSQL), how many files know its address, its format or its errors?
- [ ] Do callers get an answer in the words of the app ("not found", "no answer"), or the raw answer of the service?
- [ ] Is it decided in one place per service what happens on a timeout, a refusal or nonsense, and does each caller know which of these it can meet?
- [ ] Could the mail provider be changed by configuration alone? What about the map tiles, including the attribution, the Content Security Policy and the privacy policy that name them?

## Emails

- [ ] `src/lib/email-templates.ts` builds, `src/lib/email.ts` sends, `src/lib/smtp.ts` connects. Do callers stick to this, or do some know more than they need to?
- [ ] Sending happens in the process of the app and is logged in `EmailLog`. What does the structure offer if a process ends in the middle of a round of emails: can one tell who still has to get one? Is that limit accepted and written down?
- [ ] "Job queue for emails" is listed under "Left out for now" in `docs/planning/multi-tenancy.md`, with the condition for adding it. Has the condition been met?

## The login library

- [ ] How much of the app knows Auth.js itself rather than `src/lib/require-role.ts`, `src/lib/credentials.ts` and `src/proxy.ts`? What would an upgrade with a changed interface touch?
- [ ] Which behavior of the library is worked around (host, cookies, error cases), and is each workaround next to a reason and covered by a test?

## Replacing a service in tests

- [ ] Where do tests step in: at the network, at a module, at the database client? Is it the same place for the same service everywhere?
- [ ] Is any test double so close to the code that it repeats the assumption it should check?
- [ ] Are there branches in the app that exist only for tests or development? What keeps them from running in production?
