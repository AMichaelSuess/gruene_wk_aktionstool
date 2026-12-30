# 10. Settings, secrets and upkeep

**Intent:** Things that work without attention for a year fail on the day a certificate, version or password ends. They should announce themselves in time, and replacing them should be a known routine.

## Settings

- [ ] Do `.env.example`, the guide, `docs/configuration.md` and the code name the same variables? Look for variables that are described but not read, and the reverse.
- [ ] Which wrong value stops the start, which gets a default silently, and which shows up only when a volunteer complains?
- [ ] Settings are in two places, environment and database. Would somebody who changes the wrong one notice that nothing happens?
- [ ] Are leftovers from the setup gone (`BOOTSTRAP_ADMIN_PASSWORD`, variables of the first import)?
- [ ] How do development, test system and production differ, and has a difference already hidden a problem?

## Secrets

- [ ] For each secret: where is it used, how is it replaced, what breaks at that moment, and who has to be told? Think of `NEXTAUTH_SECRET`, `CRON_SECRET`, the passwords for database and mailbox, the access to the backup storage.
- [ ] Can each be replaced within an hour if it leaked, without having to work out the steps first?
- [ ] Do passwords or access tokens expire by themselves, and does somebody know the date?

## Certificates and domains

- [ ] Are certificates renewed for every domain, those of archived chapters included, and does a failure show up weeks before the end?
- [ ] Who pays for each domain, and who gets the reminder?

## Versions

- [ ] Do base image, Node.js, PostgreSQL and the main packages still get security updates for the next twelve months? The monthly check runs on GitHub: is it green, and is scheduling still active?
- [ ] Does the list `EXTRA_IMAGES` in `.github/scripts/check-eol.mjs` name what really runs?
- [ ] A normal deployment uses cached layers and doesn't bring new system updates. When was the last build without cache?
- [ ] How old are the open pull requests of Dependabot, and are findings of the image scan looked at?
- [ ] Is somebody responsible for the tasks that come once a year, and do they collide with a campaign?

## The server below

- [ ] Coolify, reverse proxy, firewall and operating system are outside of this repository. Is it clear who looks after them, and does this person know which settings the app relies on: labels, network, time zone, health check?
