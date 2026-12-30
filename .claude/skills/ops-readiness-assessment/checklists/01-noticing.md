# 1. Noticing that something is wrong

**Intent:** The maintainer should hear about a failure from the system before a volunteer stands alone at an information stand, and should hear about nothing else, or they stop reading.

## From outside

- [ ] Does something outside of the server check regularly that the app answers? Coolify runs on the same machine and falls silent together with it.
- [ ] Does that check cover each chapter's address, with certificate and content? `/api/health` belongs to no chapter, and answers even if a chapter's address leads to "Not found".
- [ ] Who gets the message, on which channel, and does it arrive when that person is on holiday?

## What the health check says

- [ ] What does `GET /api/health` prove, and which important failures leave it green (mail server, settings of a chapter, jobs, disk)?
- [ ] Is it set up in Coolify as the guide says? Without it, a broken container goes live.
- [ ] How does it behave during a short interruption of the database: does a hiccup restart the app or wake somebody?

## Failures nobody sees

- [ ] `sendEmail()` catches every error and returns `false`. Follow each caller: does anybody learn that a confirmation, login link, change or cancellation was not sent?
- [ ] Lines with `"serverError":true` are in the container log only. Does anybody look, or does something count them?
- [ ] A chapter with an incomplete setting is left out of `loadedChapters()` with a log line. Who notices that its address is gone?
- [ ] What can an expert see in the app itself, for example that an email to a volunteer failed?

## Log

- [ ] How far back does the log go, and does it survive a deployment? The guide relies on it to answer questions such as who exported data or why somebody got no link.
- [ ] Can the log fill the disk, and is it kept no longer than the privacy policy says?
- [ ] Can one follow a complaint ("I signed up and got nothing") from the log, the email log and the database within minutes, although addresses are not logged?

## How good is good enough?

- [ ] Is there an agreed idea of what has to work when: how long may the site be down on a normal day, and how long in the last week before an election? If not, propose two or three sentences the team can agree on, with the numbers that are already there.
- [ ] Which numbers would show within a week that signing up has become harder or emails don't arrive? Can they be read without collecting anything new about people?

## Alerts

- [ ] List every alert that exists (failed deployment, failed task, failed backup, disk, certificate, failed workflow on GitHub). For each: is it switched on, was it ever tested, and what should the reader do?
- [ ] Failed workflows go by email to whoever last changed the schedule. Is that still the right person?
