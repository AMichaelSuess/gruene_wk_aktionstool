# 12. Cron endpoints and server scripts

**Intent:** Jobs and scripts act without a person who is logged in, on all chapters, and some of them delete. They must not be startable by strangers, not do harm when they run twice or stop halfway, and not become a quiet way around the login.

## Cron endpoints

- [ ] Does every route below `/api/cron/` call `isCronAuthorized()` before anything else, and does a missing or short `CRON_SECRET` lock it?
- [ ] The endpoints can be reached from the internet, although only the container calls them. What can somebody try there, and is a wrong secret noticed or limited?
- [ ] What do the answers contain, and who can read the output of the tasks?
- [ ] What happens if a job is started twice at once, stops in the middle, or runs again right away? Compare the guards in `src/lib/cron-guard.ts` with the jobs that use them, and with two containers during a deployment.
- [ ] Is every condition checked again in the statement that deletes, so that an account that was used, or a signup that was just made, survives?
- [ ] Can data of one chapter get into an email or number of another within a run?
- [ ] Can a crafted row (time, address, name) make a job fail every time, so that signups are never deleted or nobody is reminded?

## Scripts in the container

- [ ] Which scripts does the `Dockerfile` put into the image, what can each do, and who can run them? Everybody with access to the terminal in Coolify is an admin of every chapter.
- [ ] `prisma/login-link.ts` prints a link and can set a password. Does it keep all rules of the login: inactive accounts, volunteers, the right chapter, one use, a new password afterwards?
- [ ] Do its output and that of the other scripts end up in a log that others can read?
- [ ] Does the use of a script leave a trace, as the same change in the app would? Would the person concerned notice?
- [ ] `prisma/bootstrap.ts` creates a platform admin from the environment. What if it runs again later, or with the variables still set?
- [ ] Do scripts that delete name what they will do, ask for a confirmation and refuse the wrong chapter?
- [ ] Can a script meant for development or tests (`prisma/seed.ts`, `e2e/prepare-db.ts`, `tools/rehearse-migrations.mjs`) hit the production database if `DATABASE_URL` points there?
