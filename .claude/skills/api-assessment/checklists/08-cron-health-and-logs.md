# 8. Cron, health and logs

**Intent:** nobody watches the scheduled tasks. Their answer and the log must make it obvious that something didn't happen, and allow the maintainer to find out afterwards why a person got no email.

## Cron endpoints

They are called from inside the container; the commands and times are in `docs/deployment/coolify-deployment.md`.

- [ ] Does each endpoint answer with a failure status when work was left undone, not only when a whole chapter failed? Compare emails that couldn't be sent, single rows with errors, chapters left out because their settings are incomplete.
- [ ] Is a run that takes long still answered to a caller that has a time limit? What does the task log show then, and does the work go on?
- [ ] Second call while the first is running, right after it, or an hour later: who gets an email twice, who none? Does it hold after a restart, which forgets the guard in memory?
- [ ] A run is missed or starts late, for example after midnight: is it made up for, silently skipped, or done for the wrong day? Look at how each job determines "today" and "tomorrow".
- [ ] Do the jobs that need every chapter really include archived ones, and the others leave them out?
- [ ] Are the counts in the answer enough to notice a job that runs but does nothing?

## Health

- [ ] Does `/api/health` fail exactly when restarting or stopping a deployment would help? What about a database that answers but whose migrations are missing, or settings that can't be read?
- [ ] Is it cheap and free of details for strangers?

## Finding out what happened

- [ ] A volunteer says: "I signed up and got no email." Go through the logs and tables and write down which question can be answered, and which not.
- [ ] An expert reports an error message with a time. Does the log have a line that belongs to it, with the route and the chapter?
- [ ] Do all 500 answers write a `serverError` line, and do expected mistakes of callers stay out of it?
- [ ] Do background steps that fail (`after()`, `.catch()`) leave a trace that names the operation?
- [ ] Do the lines stay free of names, addresses and tokens, as `src/lib/audit.ts` promises?
