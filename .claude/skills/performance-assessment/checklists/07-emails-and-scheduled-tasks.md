# 7. Emails and scheduled tasks

**Intent:** a reminder that arrives after the action, or a run that doesn't end before the next one, is worthless. The pauses between emails are intended, so the time they add up to has to be known.

- [ ] Calculate how long reminders and daily summary take: number of recipients times the average pause, for all live chapters one after the other. Do it for an ordinary day, the last week before an election, and with the planned number of chapters.
- [ ] When does the last recipient get their email? Is that still a reasonable hour, and does a chapter at the end of the order always wait longest?
- [ ] From how many recipients on does a run take longer than the caller waits (`wget` in the container, the scheduled task in Coolify)? Check the time limits of both, and what is reported then.
- [ ] Can a run last until the next one, or past midnight, and what do the queries for "today" and "tomorrow" select then?
- [ ] What remains unsent if a deployment falls into the run? How probable is it at the usual times?
- [ ] Two jobs at the same time: do the pauses still have the effect they are meant to have, or does the mail server see both together?
- [ ] Emails after a change or a cancellation are sent without these pauses. How long do they take with a large action, who waits for them, and does the mail server accept that many in a row?
- [ ] Is a new connection made for every email? What does it cost, and does the provider prefer it?
- [ ] Which limits does the email provider set per hour and day (its contract or documentation says so, not the repository), and how close is a busy day with confirmations, login links, reminders and changes together?
- [ ] Does preparing a run load all recipients with everything about their actions into memory? How much is that with the planned growth?
- [ ] Do the clean-up jobs do their work in portions, or everything in one go?
