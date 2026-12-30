# 2. Scheduled jobs

**Intent:** Four jobs keep promises: volunteers are reminded, contacts get their list, data is deleted when the privacy policy says so. They are started from outside the app, so if the task is missing, paused or refused, nothing in the app complains.

## Do they run?

- [ ] Is there a task for every route below `/api/cron/`, with command and time as in the guide? A job added in a release exists only after somebody has added its task by hand.
- [ ] What tells the team that a job has not run at all: a deleted task, a renamed container, a stopped scheduler, a changed time zone?
- [ ] Is there any trace in the app of when a job last succeeded? If not, what would be the smallest one that somebody would look at?
- [ ] Does every job answer with an error if part of its work failed? Compare what is counted (`errors`, `failed`, `failedChapters`, emails that couldn't be sent) with the status it returns.
- [ ] Does a failed task reach a person, or only the list of executions?

## Do they finish?

- [ ] Mail jobs wait 25 to 45 seconds between two emails. How long do they take on the evening before a big action day with several chapters, and does anything end the request before: the time limit of the task, of `wget`, of the platform?
- [ ] What happens to the rest if the container is restarted in the middle, for example by a deployment in the evening? Does a second start continue where the first stopped?
- [ ] Until when does a late or repeated run still do something sensible? Consider that both evening jobs calculate with the current date, one in UTC and one in Berlin time.
- [ ] Does a job that runs at the same time as another, or as a second container during a deployment, send anything twice?

## Winter, summer, midnight

- [ ] Do the times still make sense after the change to summer and winter time, and does the container run in UTC as required?
- [ ] Which day does each job mean, seen from Berlin, if it runs shortly before or after midnight?

## If one has stood still

- [ ] `cleanup-signups` was down for a week: does it catch up by itself? Which promise was broken in the meantime, and who has to be told?
- [ ] `cleanup-accounts` was down for a month: does anybody lose their account without the promised warning?
- [ ] `send-reminders` failed one evening: what can the team still do that night, and is it written down?
- [ ] Does one broken row stop a job for good, or only itself?
