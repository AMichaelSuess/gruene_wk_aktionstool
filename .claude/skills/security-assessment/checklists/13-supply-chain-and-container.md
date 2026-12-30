# 13. Dependencies, build and container

**Intent:** Code of others, and the machines that build and run the app, have the same access as our own code. A bad package, a pull request or a weak container must not turn into access to the data.

## Packages

- [ ] What does `npm audit` report, and does untrusted input reach the affected code? Compare with the list of ignored findings in `docs/deployment/image-maintenance.md`: is each reason still true?
- [ ] Do the `overrides` in `package.json` still fix what they were made for, and does one hold a package back?
- [ ] The login depends on a beta version of `next-auth`. Which fixes came out since, and what would be needed to update?
- [ ] Is every package in `dependencies` still used and maintained? Do packages run scripts during installation?
- [ ] Are updates for security noticed and installed quickly, including those that Dependabot is told to ignore?

## Build and release

- [ ] What can a pull request from a stranger do: run in CI with secrets, write to the repository, start a deployment? See `.github/workflows/` and the notes on preview deployments.
- [ ] Are the actions used in the workflows fixed to something their authors can't change later, and is that proportionate here?
- [ ] Does the report that CI uploads after a failed run contain anything that shouldn't be public?
- [ ] Who can push to `production`, and does a protection rule enforce passed checks? `[UNVERIFIED]` without access to the settings.
- [ ] Does a secret or personal file reach the build context, a layer or a build argument? Compare `.dockerignore` with what is really in the folder.

## Container

- [ ] Does the app run without root rights, with files it can't change, and without tools that only help an intruder?
- [ ] Which ports and addresses are open: does the database listen to more than its own network, and is the container reachable without the reverse proxy? Several checks rely on that proxy, above all the visitor's address.
- [ ] Is the size limit for requests really in place for every domain? The documentation has a command to check it.
- [ ] Does `/api/health` tell strangers more than whether the app works?
- [ ] Is staging protected, free of real data, and separated from production in secrets, database and network?
