# Aktionskoordination

Web app for coordinating campaign actions for chapters of BÜNDNIS 90/DIE GRÜNEN. Volunteers find actions on a public page with a map and sign up without an account. Experts plan their teams' actions in the internal area; admins manage teams, users and districts.

> **Fork of [maassfm/gruene_wk_aktionstool](https://github.com/maassfm/gruene_wk_aktionstool)**, the action tool of BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte. Among other things, the fork is used for the Leipzig OBM election 2027. General bug fixes and features are contributed back to the original as pull requests.

## Features

- **Public action overview** with a map, filters (district, date, time of day) and signing up for several actions at once
- **Signup without an account**, GDPR-compliant, with a honeypot and rate limiting; unsubscribe via the link in the confirmation email
- **"Meine Aktionen"**: volunteers can have their signups sent to them by email
- **Internal area** for experts and admins: create, change, cancel, filter and export actions (Excel, Signal text)
- **Excel import** with template, preview, validation and geocoding
- **Teams and districts**: an action can belong to several teams (e.g. a topic team and a local team); experts see the actions, signups and statistics of their teams
- **Emails** to volunteers (confirmation, change, cancellation, reminder the evening before) and a daily summary to contacts
- **Data minimization**: signup data is deleted 72 hours after the action, statistics are kept anonymously
- **Iframe embedding** of individual signup forms on the chapter's website

## Differences from the original

**Features**
- Actions can belong to several teams; admins can assign actions to any team or to none
- One shared action list with filters (which are remembered), export and deletion; cancelling (with an email to those signed up) is separate from deleting
- Experts see the statistics and members of their teams; everyone can change their own name and password
- Categories "Flyern", "Infostand", "Plakatieren" and "Diskussion" instead of "Straße"
- Actions for all districts (e.g. a central election party) that appear under every district filter
- Emails with a text part and tappable phone numbers
- Confirmation dialogs before deleting, feedback as toasts
- On touch devices the map is moved with two fingers, so the page can be scrolled with one finger

**Customizable without code changes**
- Settings page for platform admins: names, contact, imprint, map, privacy details and theme, effective at once
- Several chapters in one instance, each with its own address, settings, teams and accounts; platform admins create, configure and archive them in the app
- Two themes: `brutalist` (Grüne CI, default) and `emerald` (Leipzig OBM campaign)
- Name of the areas ("Stadtbezirk" instead of "Wahlkreis"), areas without numbers, map section, tile server of the map, geocoding city
- Contact form of the data protection officer instead of email and phone

**Security and privacy**: three security assessments in November 2026 ([reports](docs/assessments/security/)); the findings are fixed:
- Two-step login for experts and admins: a link by email plus the password; own devices can be trusted for 30 days
- Login lockout after failed attempts, rate limits and size limits for all public endpoints
- Origin check for API requests that change data, HSTS, stricter Content Security Policy
- Passwords with at least 12 characters; a password change ends all sessions, and one set by an admin must be changed at the next login
- Public action data without the contact details of the contacts; team isolation for experts tightened
- The signup form doesn't reveal whether an address is already signed up; unsubscribing requires a click
- Map tiles from the OpenStreetMap server of FOSSGIS e.V. in the EU instead of tile.openstreetmap.org (United Kingdom); the privacy policy names the map provider
- Audit log for exports, account changes, deletions and logins; email logs are deleted after 7 days

**Operations and quality**
- Docker image for [Coolify](docs/deployment/coolify-deployment.md) with a health endpoint
- A new database sets itself up at the first start: chapter, districts, teams and the invitation of the first admin
- Required configuration is checked before the migrations run
- Playwright end-to-end tests in addition to the Vitest tests; the tests run in the Docker build
- REST-style API paths in English (`/api/actions`, `/api/signups`, …), current dependencies, Dependabot

## For other chapters

Name, addresses, privacy details, map section and theme are settings in the database; the code and the Docker image stay unchanged. The first chapter starts with the values in [`src/lib/first-chapter.ts`](src/lib/first-chapter.ts), later a platform admin changes them on the page "Kreisverbände". Hosting and email provider are in `src/lib/platform-config.ts`. The same instance can serve more chapters, which are added there, too. If a required value is missing, the server doesn't start and names it.

- All settings and variables: [docs/configuration.md](docs/configuration.md) and [`.env.example`](.env.example)
- Deployment: [docs/deployment/coolify-deployment.md](docs/deployment/coolify-deployment.md) (with the complete configuration)

## Local development

Requirements: Node.js 24 (see `.nvmrc`) and PostgreSQL.

```bash
nvm use
npm install
cp .env.example .env          # adjust DATABASE_URL, NEXTAUTH_SECRET, NEXTAUTH_URL
npx prisma migrate dev        # create the database
npx prisma db seed            # load test data and test accounts
npm run dev -- -p 3200        # http://localhost:3200 (the address in NEXTAUTH_URL at the first start)
npm run db:platform-admin -- admin@gruene-mitte.de   # optional: open the page "Kreisverbände"
```

The login needs a link from an email. To see all emails locally, run [Mailpit](https://mailpit.axllent.org) and set `SMTP_HOST=localhost`, `SMTP_PORT=1025` and an empty `SMTP_USER` and `SMTP_PASSWORD` in `.env`; the inbox is at http://localhost:8025, and nothing reaches real addresses:

```bash
docker run -d --name mailpit --restart unless-stopped -p 127.0.0.1:1025:1025 -p 127.0.0.1:8025:8025 axllent/mailpit
```

Without a mail server, take the login link from the console of the dev server.

| Role   | Email                  | Password   |
|--------|------------------------|------------|
| Admin  | admin@gruene-mitte.de  | admin1234  |
| Expert | expert@gruene-mitte.de | expert1234 |

The seed also creates a second, invented chapter at http://musterstadt.localhost:3200, with another design and English as its default language:

| Role   | Email                      | Password   |
|--------|----------------------------|------------|
| Admin  | admin@musterstadt.example  | admin1234  |
| Expert | expert@musterstadt.example | expert1234 |

Only the seed creates these test accounts. **Never run the seed on a production database**; the first start sets it up.

More commands:

```bash
npm run check                 # type check, lint (no warnings) and Vitest
npm test                      # Vitest
npm run e2e                   # Playwright (own database, port 3300)
npm run worktree -- new <name>     # second working copy with its own branch, database and ports
npm run worktree -- remove <name>  # delete it, once its commits are in main
npm run typecheck
npm run lint
npx prisma generate           # after a change to schema.prisma or a new migration
npx prisma migrate reset      # empty the database, then "npx prisma db seed" fills it again
npx prisma studio             # database browser
```

## Documentation

- [Settings and environment variables](docs/configuration.md)
- [Login: factors per role, durations and limits](docs/implementation/login.md)
- [Deployment on Coolify](docs/deployment/coolify-deployment.md)
- [Iframe embedding](docs/embedding.md)
- [Theming](docs/design/theming.md) with the themes [brutalist](docs/design/theme-brutalist.md) and [emerald](docs/design/theme-emerald.md)
- [Guide for campaign experts](docs/anleitung-wahlkampfexperten.md)
- [Security assessments](docs/assessments/security/)
- [Architecture and conventions for developers](CLAUDE.md)

## License and origin

Originally developed by Florian Maaß for BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte ([maassfm/gruene_wk_aktionstool](https://github.com/maassfm/gruene_wk_aktionstool)). This fork is developed further by Michael Süß.

Licensed under the European Union Public Licence v. 1.2 (EUPL-1.2), see [LICENSE](LICENSE) and https://eupl.eu/1.2/de/.
