# 7. Services the API calls

**Intent:** if the map search or the mail server is slow, wrong or down, signing up and planning go on, and nobody is told something that isn't true.

Outside services today: Nominatim (`src/lib/geocoding.ts`) and SMTP (`src/lib/smtp.ts`, `src/lib/email.ts`). Search for others: `grep -rnE "fetch\(|createTransport" src/lib src/app/api`. Browsers load map tiles directly from the server in the settings; that isn't a call of the API.

- [ ] Does each call have a time limit that is shorter than the patience of the person waiting? For SMTP: connection, greeting and transfer, not only the first.
- [ ] How long does an expert wait who saves an address while an import holds the queue of the map search?
- [ ] Is "not found" kept apart from "not reachable", as far as the person should react differently? Follow `null` and thrown errors from `geocodeAddress()` and `findCity()` to the text on the page.
- [ ] After a failure: does the action keep an old point on the map that belongs to another address? Is there a way to fetch the point later?
- [ ] Is the answer of the service checked before it's stored: numbers, within a plausible area, expected fields?
- [ ] Do our requests respect the rules of the service: one per second across all chapters, a name with a contact, only what is needed? Is personal data ever part of an address search?
- [ ] Does the mail server accepting an email count as "sent"? Where does the app show or rely on that, and what happens to addresses that bounce?
- [ ] Is a wrong password or an expired certificate of the mail server noticed by someone, or only written to `EmailLog` line by line?
- [ ] Do error texts of these services reach a page or a log with a recipient in them?
- [ ] Do development and tests stay away from the real services (`e2e/geocoding-stub.mjs`, `e2e/smtp-sink.ts`)?
