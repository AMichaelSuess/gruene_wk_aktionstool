# 3. When something else is down

**Intent:** The app needs a database, a mail server and, for comfort, an address search and map tiles. If one of them fails, everything that doesn't need it goes on working, people are told the truth, and nothing is lost silently.

## Mail server

- [ ] Email is the door: without it no expert, admin or volunteer can log in on a new browser. Is the way around it (`node dist/login-link.js`) known, tried and possible for more than one person?
- [ ] A signup is saved, but the confirmation fails. The volunteer has no link to unsubscribe and no calendar entry, and the page promised an email. Is it sent again, can an expert send it again, does anybody know?
- [ ] An action is cancelled while the mail server is down. Who finds out that nobody was informed?
- [ ] Which emails are tried again by themselves, and which are lost for good? Make the list per type.
- [ ] How many emails per hour and day does the provider allow, and what happens on a busy day when all chapters share one mailbox? The limit was still an open question in `docs/planning/multi-tenancy.md`.
- [ ] Where do bounces arrive, and does somebody read them? "Sent" only means that the server accepted it.
- [ ] Are the entries for the sender's domain (SPF, DKIM, DMARC) right, also after changing provider or address? `[UNVERIFIED]` without looking them up.

## Database

- [ ] What do visitors see during a short and during a long interruption? Settings are kept in memory for this case (`src/lib/chapter-settings.ts`): how far does that carry?
- [ ] Does the app recover by itself when the database is back, or does it need a restart?
- [ ] Do requests give up in time instead of piling up (`src/lib/prisma-client.ts`, long queries, locks)?

## Address search and map

- [ ] Can actions be created, changed and imported while the search doesn't answer, and does the expert learn that the point on the map is missing?
- [ ] Can missing points be added later without opening each action?
- [ ] Does the public list work without tiles, and does an error of the map stay inside the map?
- [ ] What would happen if one of the free services blocked the server for good? Is an alternative a matter of settings?

## Restart

- [ ] Work after the response (`after()`) sends most emails. What is lost if the container is stopped at that moment, and does it get time to finish?
- [ ] What else lives only in memory, and does losing it at every restart do harm: limits, guards of the jobs, the queue of the address search?
