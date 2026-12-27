# Deployment on Coolify

This guide describes the **initial setup** of the action coordination app on an existing
Coolify instance, as well as ongoing operation (updates, rollback, troubleshooting).

Server setup, reverse proxy (Traefik), firewall and the S3 storage for database backups
are assumed here: they are part of the Coolify instance, not of this app.

> The older guide [DEPLOYMENT.md](../DEPLOYMENT.md) describes an installation with
> systemd and Nginx directly on a server. For Coolify, only this document applies.

---

## Table of contents

1. [Overview](#1-overview)
2. [Create the project and database](#2-create-the-project-and-database)
3. [Generate secrets](#3-generate-secrets)
4. [Create the application](#4-create-the-application)
5. [Environment variables](#5-environment-variables)
6. [First deployment](#6-first-deployment)
7. [Initial setup (bootstrap)](#7-initial-setup-bootstrap)
8. [Scheduled Tasks (cron jobs)](#8-scheduled-tasks-cron-jobs)
9. [Final checklist](#9-final-checklist)
10. [Deploying updates](#10-deploying-updates)
11. [Rollback](#11-rollback)
12. [Database access and backups](#12-database-access-and-backups)
13. [Troubleshooting](#13-troubleshooting)

---

## 1. Overview

| Property | Value |
|---|---|
| **Environment** | Production only (a staging environment can be added later) |
| **Branch** | `production` (already exists in the repository): Coolify deploys automatically on every push to this branch |
| **Development** | on `main`; a push to `main` does **not** trigger a deployment |
| **Build** | `Dockerfile` in the repository root (Node.js 24, Alpine) |
| **Database** | PostgreSQL 17 as a Coolify resource, daily backup to S3 |
| **Network** | its own destination `gruene-aktionstool-production` (Docker network `gruene-aktionstool-production-network`) |
| **Migrations** | run automatically when the container starts (`prisma migrate deploy`) |
| **Health check** | `GET /api/health` (also checks the database connection) |
| **Cron jobs** | Coolify Scheduled Tasks that call the cron endpoints inside the container |
| **SSL** | Let's Encrypt, automatically via Coolify/Traefik |

### What the container does

1. **Build stage:** `npm ci`, `npm test` (a failing test aborts the build),
   `npm run build`, bundling of the bootstrap script into `dist/bootstrap.js`.
2. **Runtime stage:** the standalone output of Next.js (`output: "standalone"`): the server
   with only the files of `node_modules` it loads, plus the Prisma CLI for migrations in
   `/opt/prisma-cli`. Runs as user `node`; only `.next/cache` is writable. OS packages
   are updated during the build; npm, npx, corepack and Yarn are removed
   ([image maintenance](image-maintenance.md)).
3. **Start:** `prisma migrate deploy`, then `node server.js` on port 3000 (IPv4 and IPv6,
   so `localhost` works for the wget of BusyBox). If a migration fails, the app does not
   start; Coolify then keeps the previous container running.

The container deliberately runs in the **UTC** time zone (the Node default). Action dates are
stored as UTC midnight in the database, and several routes calculate with the server's local time.
So do **not** set `TZ`.

---

## 2. Create the project and database

### Own Docker network (destination)

Without further configuration, all resources of a Coolify instance end up in the shared network
`coolify`: containers of other projects on the same server could then reach this app's database
directly. A separate **destination** isolates the app and database from it. Coolify connects the
reverse proxy to the new network automatically; domains and SSL keep working unchanged.

1. Coolify → **Servers** → select the server → **Destinations** → **Add**
2. Configuration:
   - **Name:** `gruene-aktionstool-production`
   - **Network:** `gruene-aktionstool-production-network`
3. Save.

> ⚠️ The database **and** the application must be created in **this** destination. Coolify asks
> for it when you create a resource, as soon as a server has several destinations. If the two are in
> different networks, the app cannot reach the database via the internal URL. A resource assigned
> to the wrong destination can only be migrated afterwards, not reassigned, so choose the right one
> from the start.

### Project

1. Coolify → **Projects** → **New Project**
2. **Name:** `Aktionskoordination`
3. **Description:** `Wahlkampf-Aktionskoordination (Production)`

### PostgreSQL database

1. In the project: **New Resource** → **Database** → **PostgreSQL 17**, choose
   `gruene-aktionstool-production` as the destination
2. Configuration:
   - **Name:** `aktionskoordination-db`
   - **Database Name:** `gruene_aktionen`
   - **Username / Password:** let Coolify generate them
3. Enable **Scheduled Backups**:
   - **Frequency:** `0 2 * * *` (daily at 02:00 UTC)
   - **S3:** select the S3 storage already set up on the instance
4. **Network settings:**
   - **SSL:** `Disabled`: the app and database talk to each other only inside their own Docker
     network on the same server.
   - **Access:** `Private` ⚠️: `Public` would make the database reachable from the internet via the
     Coolify proxy. Public port and proxy timeout then don't matter.
   - **Port mappings:** `127.0.0.1:<PORT>:5432` for access via SSH tunnel (see
     [section 12](#12-database-access-and-backups)). Choose a free port
     (`sudo ss -ltnp | grep -E ':54[0-9]{2}'` shows the ports in use). The `127.0.0.1` prefix is
     essential: without it, Docker opens the port on all interfaces, bypassing the firewall
     (ufw).
5. Click **Start**.
6. Note down the **internal Postgres URL** (section "Internal URL", starts with `postgres://`):
   it becomes `DATABASE_URL`.

---

## 3. Generate secrets

Run locally and store the values in Bitwarden (or another password manager):

```bash
# NEXTAUTH_SECRET: signs the login sessions (at least 32 characters)
openssl rand -base64 32

# CRON_SECRET: protects the cron endpoints (at least 32 characters, otherwise they are locked)
openssl rand -hex 32

# BOOTSTRAP_ADMIN_PASSWORD: password of the first admin account (at least 12 characters)
openssl rand -base64 18
```

> **Caution:** If `NEXTAUTH_SECRET` is changed later, all users are signed out.

---

## 4. Create the application

1. In the project: **New Resource** → **Application**, choose
   `gruene-aktionstool-production` as the destination (the same as for the database)
2. **Type:** **Git Repository (with GitHub App)**: only with this does Coolify set up the webhook for
   automatic deployments. (Not the "Dockerfile" tile: that one is for a Dockerfile pasted into
   Coolify without Git; the Dockerfile build pack is chosen in step 3.)
   - **Source:** the instance's GitHub App → repository `gruene_wk_aktionstool` (your own fork)
   - If the repository doesn't show up, the GitHub App has no access to it. On GitHub, add the
     repository under **Settings** → **Applications** → **Installed GitHub Apps** → Coolify app →
     **Configure** → **Repository access**.
3. Configuration:
   - **Branch:** `production` ⚠️ not `main`
   - **Build Pack:** `Dockerfile`
   - **Base Directory:** `/`
   - **Dockerfile Location:** `/Dockerfile`
   - **Ports Exposes:** `3000`
   - **Auto Deploy:** ✅ enabled (deploys on every push to `production`)
   - **Watch Paths:** leave empty. Pushes to `production` happen only deliberately as releases, and
     every release should deploy. A path list would have to contain every build-relevant file in the
     root (`package-lock.json`, `next.config.ts`, …): a file added later but forgotten in the list
     would then silently not trigger a deployment.
4. **Domains:** `https://<DOMAIN>` (e.g. `https://aktionen.<chapter>.de`)
   - The DNS A record (and the AAAA record, if any) must point to the Coolify server,
     otherwise Let's Encrypt cannot issue a certificate.

### Health check

Under **Health Checks**:

| Setting | Value |
|---|---|
| Enabled | ✅ |
| Path | `/api/health` |
| Port | `3000` |
| Interval | `30s` |
| Timeout | `5s` |
| Retries | `3` |
| Start Period | `60s` |

The Dockerfile deliberately contains no `HEALTHCHECK` instruction: the health check is defined
only here. If it is disabled, Coolify switches over during a deployment even to a container
that doesn't work.

`/api/health` responds with `200 {"status":"ok"}` when the app is running and the database is
reachable, otherwise with `503 {"status":"error"}`.

### Request size limit

Next.js reads a request body without an upper limit. The app's own public endpoints
limit it themselves, but the second login step (NextAuth) does not. So that nobody can fill the container's
memory with huge requests, Traefik limits all requests to 6 MB (enough for the
Excel import of at most 5 MB).

Under **General** → **Container Labels** (switch off **Readonly labels** if needed):

1. Add a middleware (`<NAME>` can be chosen freely, e.g. `aktionen`):
   ```
   traefik.http.middlewares.<NAME>-body-limit.buffering.maxRequestBodyBytes=6291456
   ```
2. Append the name to the existing line `traefik.http.routers.https-0-<…>.middlewares=…`;
   the existing entries stay, e.g.:
   ```
   traefik.http.routers.https-0-<…>.middlewares=gzip,<NAME>-body-limit
   ```
3. Save and **Redeploy**.

Check it (if Traefik responds with `413`, the limit is in effect):

```bash
head -c 7000000 /dev/zero | curl -s -o /dev/null -w "%{http_code}\n" -X POST \
  --data-binary @- https://<DOMAIN>/api/auth/callback/credentials
```

Coolify regenerates the labels when the domain or ports change: afterwards, check whether the
middleware is still there.

---

## 5. Environment variables

Under **Environment Variables**. Via **Developer view**, all variables can be pasted at once in
`.env` format. Enter the values there **without** surrounding quotes, and after the first
deployment check on the privacy page that special characters and umlauts come through
correctly.

Each variable has two switches in Coolify:

- **Available at Buildtime**: the value is available during `docker build`
- **Available at Runtime**: the value is available to the running container

The tables below state which switches must be set.

### 5.1 Secrets: Runtime only

⚠️ For these variables, **uncheck "Available at Buildtime"**. Build arguments end up in the
image's metadata; secrets don't belong there.

| Variable | Value |
|---|---|
| `DATABASE_URL` | internal Postgres URL from [section 2](#postgresql-database) |
| `NEXTAUTH_SECRET` | from [section 3](#3-generate-secrets) |
| `CRON_SECRET` | from [section 3](#3-generate-secrets) |
| `SMTP_PASSWORD` | password of the SMTP mailbox |
| `BOOTSTRAP_ADMIN_PASSWORD` | only for the initial setup, delete afterwards ([section 7](#7-initial-setup-bootstrap)) |

### 5.2 Required values: Runtime

| Variable | Example | Note |
|---|---|---|
| `NEXTAUTH_URL` | `https://<DOMAIN>` | **Must be set.** Base for all links in emails (unsubscribe links!). If the value is missing, the app does not start. |
| `AUTH_TRUST_HOST` | `true` | needed behind the reverse proxy |
| `SMTP_HOST` | `smtp.example.org` | **Must be set.** Every login starts with an email; if the value is missing, the app does not start. |
| `SMTP_PORT` | `587` | |
| `SMTP_SECURE` | `false` | `true` only for port 465. With `false` (port 587), STARTTLS is mandatory: if the server doesn't offer it, nothing is sent. |
| `SMTP_USER` | `aktionen@<DOMAIN>` | |
| `EMAIL_FROM` | `aktionen@<DOMAIN>` | must match the SMTP account |
| `EMAIL_FROM_NAME` | `BÜNDNIS 90/DIE GRÜNEN Leipzig` | |
| `BOOTSTRAP_ADMIN_EMAIL` | `first.last@example.org` | only for the initial setup |
| `BOOTSTRAP_ADMIN_NAME` | `First Last` | optional, default `Admin` |

### 5.3 Build variables: Buildtime **and** Runtime

These values are baked into the application during the build. **After a change, a
redeploy is needed** (rebuilding the image); a restart is not enough.

| Variable | Example | Effect |
|---|---|---|
| `NEXT_PUBLIC_ORG_SHORT_NAME` | `B90/GRÜNE Leipzig` | Short name: browser tab, email subjects, headers on narrow screens |
| `NEXT_PUBLIC_ORG_FULL_NAME` | `BÜNDNIS 90/DIE GRÜNEN Leipzig` | Full name: headers, emails, footer, privacy policy, meta description (until November 2026 `ORG_FULL_NAME`) |
| `NEXT_PUBLIC_MAP_CENTER` | `51.3397,12.3731` | Initial map view (latitude,longitude) |
| `NEXT_PUBLIC_MAP_ZOOM` | `12` | Zoom level of the initial view |
| `NEXT_PUBLIC_DISTRICT_LABEL` | `Stadtbezirk` | Name of the area unit (default "Wahlkreis"; here "Stadtbezirk") |
| `NEXT_PUBLIC_DISTRICT_LABEL_PLURAL` | `Stadtbezirke` | |
| `NEXT_PUBLIC_DISTRICT_LABEL_SHORT` | `Stadtbezirk` | |
| `NEXT_PUBLIC_DISTRICT_NUMBERS` | `false` | Areas have no numbers: filters, map, lists and exports show only names (default: number and name) |
| `NEXT_PUBLIC_THEME` | `emerald` | Visual theme: `brutalist` (default) or `emerald` (design of the 2027 mayoral campaign): colors, font, shapes, logo/wordmark, map markers and emails |
| `ALLOWED_EMBED_DOMAIN` | `https://www.<chapter>.de` | Domain that may embed the sign-up form via `<iframe>`; empty = no embedding |

The Dockerfile passes exactly these variables through to the build. If a new
`NEXT_PUBLIC_*` variable is added, it must also be added there as an `ARG`.

### 5.4 Chapter configuration: Runtime

Controls the privacy policy, imprint, email texts and geocoding. These values are read at
runtime; after a change, a **Restart** is enough.

> ⚠️ **All values are optional and fall back to Berlin-Mitte.** A missing variable
> therefore doesn't cause an error but **wrong information**, such as the Berlin
> data protection officer in the privacy policy. So set all variables and, after the
> deployment, check the privacy policy and imprint in the browser.

| Variable(s) | Content |
|---|---|
| `ORG_LEGAL_NAME`, `ORG_RESPONSIBLE`, `ORG_SUBTITLE` | legal name, controller (responsible body), subtitle |
| `ORG_TEAM_NAMES` | sign-off of the emails to volunteers |
| `CONTACT_EMAIL`, `WEBSITE_URL`, `IMPRINT_URL` | contact and website of the chapter |
| `ADDRESS_STREET`, `ADDRESS_POSTAL_CODE`, `ADDRESS_CITY` | address of the chapter office |
| `GEOCODING_CITY` | city appended to addresses during geocoding (default `ADDRESS_CITY`) |
| `DPO_NAME`, `DPO_STREET`, `DPO_POSTAL_CODE`, `DPO_CITY`, `DPO_EMAIL`, `DPO_PHONE` | data protection officer (DPO) |
| `DPO_CONTACT_URL` | contact form of the DPO (optional). If it is set, `DPO_EMAIL` and `DPO_PHONE` may be missing: they are then not shown instead of falling back to Berlin. |
| `SUPERVISORY_AUTHORITY_NAME`, `SUPERVISORY_AUTHORITY_STREET`, `SUPERVISORY_AUTHORITY_POSTAL_CODE`, `SUPERVISORY_AUTHORITY_CITY`, `SUPERVISORY_AUTHORITY_PHONE`, `SUPERVISORY_AUTHORITY_EMAIL`, `SUPERVISORY_AUTHORITY_URL` | responsible data protection supervisory authority (differs per federal state) |
| `HOSTING_PROVIDER`, `HOSTING_ADDRESS`, `HOSTING_LOCATION`, `HOSTING_PRIVACY_URL` | processor for hosting: here the provider of the Coolify server, not the default Hetzner |
| `EMAIL_PROVIDER`, `EMAIL_PROVIDER_PRIVACY_URL` | processor for email |
| `PRIVACY_POLICY_DATE` | date of the privacy policy version, e.g. `Oktober 2026` |
| `DISTRICTS_JSON` | electoral districts or city districts as a JSON array, e.g. `[{"number":1,"name":"Mitte"},{"number":2,"name":"Nordost"}]`: see the note below |

> ⚠️ **`DISTRICTS_JSON` is read in two places:** by the initial setup
> ([section 7](#7-initial-setup-bootstrap)), which creates the city districts and teams from it, and
> **at runtime** by the Excel template, which takes the examples in the "Stadtbezirk" column
> from it. If the variable is missing, the template shows the Berlin electoral districts. So leave the
> variable set permanently. The import itself matches the name or number to the city districts in the
> database.

Example values and defaults are in [`.env.example`](../../.env.example), the concrete values
for Leipzig in [section 5.5](#55-configuration-for-the-leipzig-mayoral-election-2027).

### Do not set

| Variable | Reason |
|---|---|
| `NODE_ENV` | is set to `production` in the Dockerfile; during the build, `production` would leave out the devDependencies (tests, TypeScript) |
| `PORT` | is set to `3000` in the Dockerfile |
| `TZ` | the container must run in UTC (see [section 1](#what-the-container-does)) |

### 5.5 Configuration for the Leipzig mayoral election 2027

The complete configuration for pasting via **Developer view**. It is based on the local
development environment; only the domain, SMTP and the secrets differ.

The mayoral election has no electoral districts. Instead, the app uses the **10 Leipzig
city districts** and calls them "Stadtbezirk" throughout the user interface. The
city districts have no numbers; with `NEXT_PUBLIC_DISTRICT_NUMBERS=false` the app shows only
their names (the numbers 1–10 only set the order internally). Internally, the variables and database tables are called `DISTRICT…` and `districts`.

```env
# ── Secrets: Runtime only, uncheck "Available at Buildtime" ──
DATABASE_URL=<internal Postgres URL from Coolify>
NEXTAUTH_SECRET=<openssl rand -base64 32>
CRON_SECRET=<openssl rand -hex 32>
SMTP_PASSWORD=<SMTP password>
BOOTSTRAP_ADMIN_PASSWORD=<openssl rand -base64 18, delete after the initial setup>

# ── Required values ──
NEXTAUTH_URL=https://aktionen.gruene-leipzig.de
AUTH_TRUST_HOST=true
SMTP_HOST=<SMTP server>
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=aktionen@gruene-leipzig.de
EMAIL_FROM=aktionen@gruene-leipzig.de
EMAIL_FROM_NAME=BÜNDNIS 90/DIE GRÜNEN Leipzig
BOOTSTRAP_ADMIN_EMAIL=<email of the first admin>
BOOTSTRAP_ADMIN_NAME=<first and last name>

# ── Build variables: Buildtime AND Runtime ──
NEXT_PUBLIC_ORG_SHORT_NAME=B90/GRÜNE Leipzig
NEXT_PUBLIC_ORG_FULL_NAME=BÜNDNIS 90/DIE GRÜNEN Leipzig
NEXT_PUBLIC_MAP_CENTER=51.3397,12.3731
NEXT_PUBLIC_MAP_ZOOM=12
NEXT_PUBLIC_DISTRICT_LABEL=Stadtbezirk
NEXT_PUBLIC_DISTRICT_LABEL_PLURAL=Stadtbezirke
NEXT_PUBLIC_DISTRICT_LABEL_SHORT=Stadtbezirk
NEXT_PUBLIC_DISTRICT_NUMBERS=false
NEXT_PUBLIC_THEME=emerald
# ALLOWED_EMBED_DOMAIN=https://gruene-leipzig.de   (only if forms are embedded)

# ── Chapter configuration: Runtime ──
ORG_LEGAL_NAME=BÜNDNIS 90/DIE GRÜNEN Kreisverband Leipzig
ORG_RESPONSIBLE=Kreisvorstand BÜNDNIS 90/DIE GRÜNEN Leipzig
ORG_SUBTITLE=Wahlkampfteam
ORG_TEAM_NAMES=Euer Wahlkampfteam
CONTACT_EMAIL=info@gruene-leipzig.de
WEBSITE_URL=gruene-leipzig.de
IMPRINT_URL=https://gruene-leipzig.de/impressum/
ADDRESS_STREET=Hohe Straße 58
ADDRESS_POSTAL_CODE=04107
ADDRESS_CITY=Leipzig
DPO_NAME=Vetter Consulting
DPO_STREET=Oschatzer Str. 46
DPO_POSTAL_CODE=01127
DPO_CITY=Dresden
DPO_CONTACT_URL=https://gruene-sachsen.de/datenschutz/anfrage-zum-datenschutz/
SUPERVISORY_AUTHORITY_NAME=Sächsische Datenschutz- und Transparenzbeauftragte
SUPERVISORY_AUTHORITY_STREET=Maternistraße 17
SUPERVISORY_AUTHORITY_POSTAL_CODE=01067
SUPERVISORY_AUTHORITY_CITY=Dresden
SUPERVISORY_AUTHORITY_PHONE=+49 351 85471-101
SUPERVISORY_AUTHORITY_EMAIL=post@sdtb.sachsen.de
SUPERVISORY_AUTHORITY_URL=https://www.datenschutz.sachsen.de
HOSTING_PROVIDER=netcup GmbH
HOSTING_ADDRESS=Emmy-Noether-Straße 10, 76131 Karlsruhe
HOSTING_LOCATION=Deutschland
HOSTING_PRIVACY_URL=https://www.netcup.com/de/kontakt/datenschutzerklaerung
EMAIL_PROVIDER=Verdigado eG
EMAIL_PROVIDER_PRIVACY_URL=https://www.verdigado.com/datenschutz
PRIVACY_POLICY_DATE=Oktober 2026
DISTRICTS_JSON=[{"number":1,"name":"Mitte"},{"number":2,"name":"Nordost"},{"number":3,"name":"Ost"},{"number":4,"name":"Südost"},{"number":5,"name":"Süd"},{"number":6,"name":"Südwest"},{"number":7,"name":"West"},{"number":8,"name":"Alt-West"},{"number":9,"name":"Nordwest"},{"number":10,"name":"Nord"}]
```

`GEOCODING_CITY` is not set and therefore falls back to `ADDRESS_CITY` (Leipzig).

---

## 6. First deployment

Prerequisite: `production` contains the current state of `main` with the `Dockerfile`;
otherwise first do a release as in [section 10](#10-deploying-updates).

1. Click **Deploy** in the application (from now on this happens automatically on every push
   to `production`).
2. Follow the build log. The build takes a few minutes; `npm test` and `npm run build` must
   complete without errors.
3. After the start, the container log (**Logs**) must show:

   ```
   All migrations have been successfully applied.
   ...
   ✓ Ready in ...
   ```

4. Check the health check:

   ```bash
   curl https://<DOMAIN>/api/health
   # {"status":"ok"}
   ```

The database now contains all tables, but no electoral districts and no account yet.

---

## 7. Initial setup (bootstrap)

The bootstrap script creates:

- the city districts from `DISTRICTS_JSON`,
- **one team per city district** named "Team <city district>" (e.g. "Team Alt-West"),
- an admin account from `BOOTSTRAP_ADMIN_*`.

It creates **no** demo data.

> ⚠️ **Never run `prisma db seed` in production.** The seed creates demo accounts with
> known passwords (`admin1234`, `expert1234`) and demo actions.

1. Check that `DISTRICTS_JSON`, `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`
   are set and that the container was restarted after setting them.
2. In the application: **Terminal** → select the container → run:

   ```bash
   node dist/bootstrap.js
   ```

   Expected output:

   ```
   District 1: Mitte
     Team created: Team Mitte
   District 2: Nordost
     Team created: Team Nordost
   ...
   District 10: Nord
     Team created: Team Nord
   Admin account vorname.nachname@example.org created
   ```

3. **Delete `BOOTSTRAP_ADMIN_PASSWORD` in Coolify** (and optionally the other
   `BOOTSTRAP_ADMIN_*` variables), then Restart. `DISTRICTS_JSON` stays set.
4. Sign in with the admin account at `https://<DOMAIN>/login`: enter the address, open the link in the
   email, enter the password. **This needs working SMTP.** If no email arrives, see
   [Nobody can log in](#nobody-can-log-in-emergency-access); the reason is in the `email_logs` table.
5. Under **Admin** → **"Benutzer*innen"**, create the accounts of the team leads and assign each to
   the team of their city district. Each person gets an invitation by email and chooses their password
   with the link in it.
6. Create a **second admin account**, so that one admin can send the other a link for a new password.

The script can be run again safely:

- City districts are updated by their number (changed names are applied).
  City districts that are no longer in `DISTRICTS_JSON` are kept; the script prints
  a warning about them.
- A team is only created for city districts that don't have a team assigned yet. Teams renamed
  in the admin area stay unchanged. A deleted team, however, is created again by the script on
  the next run.
- An existing account is **not** changed, not even its password.
- If `DISTRICTS_JSON` is invalid, the script aborts instead of creating the Berlin-Mitte
  defaults. If the variable is missing entirely, the defaults are used (with a warning).

---

## 8. Scheduled Tasks (cron jobs)

The four cron endpoints are set up as **Scheduled Tasks** of the application. Coolify runs
the command inside the running container; `CRON_SECRET` is available there as an environment
variable. The image has no `curl`: the commands use the `wget` of BusyBox (part of Alpine).
`--post-data=` sends an empty POST, and `wget` exits with an error on any HTTP error status, so
a failed run shows up in the task log.

In the application: **Scheduled Tasks** → **Add**

| Name | Command | Frequency (UTC) |
|---|---|---|
| `daily-summary` | `wget -q -O- --post-data= --header "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/daily-summary` | `0 19 * * *` |
| `cleanup-signups` | `wget -q -O- --post-data= --header "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/cleanup-signups` | `0 * * * *` |
| `cleanup-accounts` | `wget -q -O- --post-data= --header "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/cleanup-accounts` | `0 8 * * *` |
| `send-reminders` | `wget -q -O- --post-data= --header "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/send-reminders` | `0 17 * * *` |

Under **Container**, enter the application's container each time (with a single application
it is usually preselected).

| Task | Purpose | Time |
|---|---|---|
| `daily-summary` | daily summary to the contacts | 21:00 summer time / 20:00 winter time. The endpoint calculates with the UTC date, so it must not run after 24:00 UTC. |
| `cleanup-signups` | deletes signup data 72 h after the action ends, email logs after 7 days and expired login links (GDPR) | hourly |
| `cleanup-accounts` | tells volunteers whose account is unused for 12 months that it will be deleted, reminds them and deletes it (GDPR; [details](../implementation/login.md#inactive-accounts)) | 10:00 summer time / 09:00 winter time |
| `send-reminders` | reminder to signed-up volunteers on the evening before the action | 19:00 summer time / 18:00 winter time |

**Time zone:** Coolify interprets the frequency in the time zone set under **Servers** →
server → **General** → **Timezone**. The times above assume **UTC**: check the setting
once.

**Check:** Start each task once via **Execute Now**. The **Executions** must show a
JSON response such as `{"message":"Cleaned up 0 actions, ..."}`. If `401` or `Not signed in`
appears instead, `$CRON_SECRET` was not resolved: then enter the command as
`sh -c '<command>'`.
Starting a task again doesn't send anyone a second reminder, daily summary or deletion notice: whoever already got one
is skipped; if the task is still running, it responds with `409`.

---

## 9. Final checklist

- [ ] `https://<DOMAIN>` loads with a valid certificate
- [ ] `https://<DOMAIN>/api/health` returns `{"status":"ok"}`
- [ ] Health check in Coolify is enabled and green
- [ ] Request size limit is in effect (the check command returns `413`, see [section 4](#request-size-limit))
- [ ] Login with the bootstrap admin works, including the email with the link
- [ ] There are at least two active admin accounts
- [ ] Login emails reach the providers the team uses, and not the spam folder
- [ ] Emergency login script tried once ([section 13](#nobody-can-log-in-emergency-access))
- [ ] `BOOTSTRAP_ADMIN_PASSWORD` is deleted from Coolify
- [ ] **Privacy policy** (`/privacy`) shows the correct information: chapter,
      data protection officer, supervisory authority, hosting provider, email provider
- [ ] **Imprint** (`/imprint`) is correct
- [ ] Header and login page show the correct short name
- [ ] Map starts over the correct place
- [ ] Test signup done: the confirmation email arrives, the unsubscribe link leads to `<DOMAIN>`
- [ ] All three Scheduled Tasks run once manually, response without errors
- [ ] Database backup run once manually (**Backup Now**) and visible in the S3 storage
- [ ] Data processing agreement (DPA, German "AVV") with the hosting provider is in place

---

## 10. Deploying updates

Development happens on `main`. A push to `main` deploys nothing; only merging into
`production` triggers the deployment.

```bash
# 1. Changes on main
git checkout main
git push origin main

# 2. Release: bring main into production
git checkout production
git pull origin production
git merge --ff-only main
git push origin production
# → Coolify builds and deploys automatically

git checkout main
```

`--ff-only` ensures that `production` always corresponds to exactly one state of `main`.
If it fails, someone committed directly to `production`: clarify that first before merging.

### Before releases with a database migration

If the release contains new files under `prisma/migrations/`:

1. Coolify → database → **Backups** → **Backup Now**
2. Then deploy as above. The migration runs when the container starts; its result is in the
   container log.

For the release with `20261222120000_rename_schema_to_english` (English table and
column names), [rename-migration.md](rename-migration.md) applies instead: trial run on a
copy, fingerprint before and after, rollback script.

### After the deployment

- Build and container log without errors
- `curl https://<DOMAIN>/api/health`
- a short walkthrough: home page, login, dashboard

### Release with the two-step login

For the release with the migrations `20261227120000_login_tokens` and `20261227180000_password_links`:

1. Check that every active account has an address whose mailbox the person can open, and that there
   are at least two active admins.
2. Test the delivery to the providers the team uses, including the spam folder. The sign-up
   confirmation comes from the same sender, so the running version is enough for that.
3. Check that `SMTP_HOST` is set (Runtime). Without it, the new version does not start.
4. Have the new privacy text checked (login emails, trusted-browser cookie, session length, login log)
   and set `PRIVACY_POLICY_DATE` to the month of the release.
5. Tell the experts in advance: from now on, a link by email comes before the password.
6. Take a database backup and deploy at a quiet time, not right before a campaign weekend. Running
   sessions stay valid until they expire.
7. Log in once with the link, and run the emergency script once.

Rollback: start the previous image. The migrations only add things, so the old version works with them.

### Release with volunteer accounts

For the release with the migrations `20261227200000_volunteer_role`, `20261227200100_volunteer_accounts`,
`20261227210000_account_deletion_notice`, `20261227210100_account_details` and `20261227220000_account_tokens`:

1. Have the data protection officer check the new privacy text. It is on `/privacy`;
   `src/__tests__/golden/privacy/account-sections.txt` has the part on accounts as plain text. The check doesn't have to
   be finished before the release; adjust text and deadlines afterwards if needed. Points to ask about:
   - Consent to having an account (Art. 9 GDPR). Is it the right basis for experts and admins too, who can't log in
     without it?
   - The deadlines for inactive volunteer accounts: a notice after 12 months, deletion 30 days later.
   - Volunteer accounts an admin has deactivated are not deleted automatically. The text doesn't say so.
   - Sessions of 7 days.
   - The link "Konto anlegen" in the confirmation of a signup, valid for 24 hours.
   - How long server logs are kept. The text doesn't say.
   - The accounts of experts and admins are deleted as soon as they no longer manage actions. Nothing does this
     automatically: go through the user list after every campaign, and when someone leaves.

   Set `PRIVACY_POLICY_DATE` to the month of the release. `ACCOUNT_DELETION_DATE` is no longer used; remove it.
2. **Tell the experts and admins in advance:** at their next login they are asked once to agree to having an account.
   Whoever doesn't agree can't log in any more. Running sessions stay valid until they expire, after 7 days at the
   latest.
3. Take a database backup and deploy at a quiet time.
4. Add the scheduled task `cleanup-accounts` ([section 8](#8-scheduled-tasks-cron-jobs)). The first notices are due
   12 months after the release at the earliest, but the privacy page promises them from the start, and nothing else
   would remind you to add it. Run it once: it answers `{"notices":0,"reminders":0,"deleted":0,"failed":0}`.
5. Log in once as an admin and once with a new address, create an account, sign up for a test action, see it under
   "Meine Anmeldungen", unsubscribe and delete the account again.

**Rolling back is unsafe as soon as there is a volunteer account.** The migrations only add things, but the old
version doesn't know the role and expects a password on every account: the user administration then shows only
errors, and people without a password can't log in. Fix the problem in a new release instead. If the old image must
run anyway:

1. Check whether it matters at all:

   ```sql
   SELECT id, role, active FROM users WHERE role = 'VOLUNTEER' OR password IS NULL;
   ```

   No rows: start the old image.
2. Otherwise take a backup and keep the result of the query. Then turn these accounts into inactive ones that the old
   version can read. `none` is not a hash, so no password matches it:

   ```sql
   UPDATE users
   SET role = CASE WHEN role = 'VOLUNTEER' THEN 'EXPERT'::"Role" ELSE role END,
       active = false, password = 'none', "sessionVersion" = "sessionVersion" + 1
   WHERE role = 'VOLUNTEER' OR password IS NULL;
   ```

3. When the new version runs again, set role and status back with the saved list, and `password` to `NULL`.

### Keeping images up to date

Image scanning in Coolify, deployments without build cache for OS security updates, the monthly
end-of-life check of the base images and the yearly version upgrades are described in
[image-maintenance.md](image-maintenance.md).

---

## 11. Rollback

### Rolling back code

**Option A: via Coolify (fast):** In the application, under **Rollback**, select an earlier image
and start it. Coolify keeps the most recent images.

**Option B: via Git (permanent):**

```bash
git checkout production
git revert <commit>      # or several commits
git push origin production
```

The revert must then also be brought into `main` (`git checkout main && git merge production`),
otherwise the next `--ff-only` fails.

### Migrations

Prisma does **not** roll back migrations automatically. An older image usually also starts
with a newer schema, as long as the migration only added columns or tables. For
destructive migrations (columns deleted or renamed), only the backup helps:

1. Stop the application in Coolify
2. Restore the database from the backup taken before the release
3. Start the older image or deploy the revert

An exception although nothing was deleted: with volunteer accounts, see
[Release with volunteer accounts](#release-with-volunteer-accounts).

---

## 12. Database access and backups

### Access via SSH tunnel

The database is published only on the server's `127.0.0.1` (port mapping from
[section 2](#postgresql-database)). Access from your own computer:

```bash
ssh -N -L 5440:127.0.0.1:<PORT> <USER>@<COOLIFY-SERVER>
```

Then connect, e.g. with pgAdmin, DBeaver or `psql`, to `localhost:5440`; the user and
password are shown in Coolify on the database. For Prisma Studio:

```bash
DATABASE_URL="postgresql://<USER>:<PASSWORD>@localhost:5440/gruene_aktionen" npx prisma studio --port 3201
```

> The database contains personal data of volunteers. Don't store copies on your own
> computer that aren't immediately needed.

### Backups

- **Automatic:** daily at 02:00 UTC to S3 (see [section 2](#postgresql-database))
- **Manual:** database → **Backups** → **Backup Now**
- **Restore:** database → **Backups** → desired execution → **Restore**

Signup data is deleted 72 h after the action ends, but stays in older backups until the
retention period expires. Keep the backup retention in Coolify correspondingly short and
take it into account in the privacy policy.

---

## 13. Troubleshooting

### Nobody can log in: emergency access

Without working email, nobody can start a new session. Then the container can print a login link for an
existing active account. In the application: **Terminal** → select the container → run:

```bash
node dist/login-link.js first.last@example.org
```

The link is valid for 15 minutes and one login, and the password is still required. If the last
remaining admin forgot theirs, the script can also set a new one, which must be changed after the login:

```bash
node dist/login-link.js first.last@example.org --reset-password
```

The script refuses volunteers: they have no password, and the printed link alone would open their account.

Pass the link and password on to nobody but the owner of the account, and confirm who is asking, for
example with a call. A reset request is a classic trick.

### Common problems

| Symptom | Cause / solution |
|---|---|
| Build aborts at `npm test` | A test fails: reproduce it locally with `npm test`. The previous deployment keeps running. |
| Container doesn't start, log shows a Prisma error | `DATABASE_URL` wrong or database not started; for `migrate deploy` errors, check the migration. |
| Health check fails, `/api/health` returns 503 | The app is running, but the database is not reachable. The container log shows a JSON line with `"route":"GET /api/health"` and the error. |
| Login fails, log shows `[auth][error] MissingCSRF` | The app is opened at a different address than the one in `NEXTAUTH_URL`: usually via `http://` (e.g. via the sslip.io domain generated by Coolify, or before the certificate is issued), while `NEXTAUTH_URL` starts with `https://`. Auth.js then sets the CSRF cookie as a `__Host-`/`Secure` cookie, which the browser discards over http. Solution: open the app only at the domain from `NEXTAUTH_URL` via https; remove the generated domain in Coolify. |
| Login keeps redirecting to `/login` | `NEXTAUTH_URL` doesn't match the domain, or `AUTH_TRUST_HOST` is missing. |
| All users suddenly signed out | `NEXTAUTH_SECRET` was changed. |
| Links in emails point to the wrong domain | `NEXTAUTH_URL` is missing or wrong. |
| No emails, or nobody gets a login link | SMTP server not reachable or credentials wrong. To log in anyway, see [below](#nobody-can-log-in-emergency-access). Every attempt is logged (Prisma model `EmailLog`); failures with the prefix `FAILED:`. |
| Header, map or area name wrong | A build variable ([5.3](#53-build-variables-buildtime-and-runtime)) is missing or "Available at Buildtime" is not set: fix it and **Redeploy**. |
| Privacy policy/imprint shows Berlin-Mitte | A variable from [5.4](#54-chapter-configuration-runtime) is missing: set it and Restart. |
| Scheduled Task returns `Not signed in` | `CRON_SECRET` not resolved in the command: see [section 8](#8-scheduled-tasks-cron-jobs). |
| Finding out who exported data or changed accounts | For this, the app writes one JSON line with `"audit":true` to the container log per event (event, account ID, time, count; no names or email addresses). Search the log for `"audit":true`. How long Coolify keeps the logs depends on the server setting. |
| Suspected password guessing or attempts to access other people's actions | Failed logins (`LOGIN_FAILED`, with IP, reason and a short hash instead of the email address), login lockouts (`LOGIN_LOCKED`) and denied access (`ACCESS_DENIED`) are also in the log as `"audit":true` lines. Same hash = same email address. Reasons: `password` = wrong password, `noProof` = no valid link or trusted browser (the password was not checked), `noPassword` = link of an expert or admin without a password, `noConsent` = the person has not agreed to having an account, `locked` = attempt during a lockout (at most one line a minute). |
| Someone gets no invitation or no link for a new password | Search the log for `PASSWORD_LINK_SENT` with their account ID: `"sent":false` means the mail server refused it, the reason is in `EmailLog`. The link can be sent again on the edit page of the account; only the newest one works. |
| Someone gets no login email | Search the log for `LOGIN_LINK_SENT` with their account ID: `"sent":true` means the mail server accepted it, so check the spam folder; `"sent":false` means it refused, the reason is in `EmailLog`. `LOGIN_LINK_LIMITED`: too many emails, `limit` says which limit (see [login.md](../implementation/login.md#limits)). `LOGIN_LINK_REFUSED` (search by the time of the attempt): `inactive` = the account is deactivated. |
| An expert is offered "Konto anlegen", or sees no actions after the login | They used another address than the one of their account: the log shows `LOGIN_LINK_SENT` with `"newAddress":true`, or `ACCOUNT_CREATED`. They should log in with the right one. A volunteer account created by mistake can be deleted under "Mein Konto" or in the user administration. The address itself is never logged. |
| The app reports "Serverfehler" | Search the log for `"serverError":true`: route, error type, Prisma code and the first line of the message. |
| Container doesn't start, log shows `Configuration incomplete` | At startup, the app checks `DATABASE_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET` (at least 32 characters), `CRON_SECRET` (at least 32 characters) and `SMTP_HOST`. The missing values are in the log: set them in Coolify and redeploy. |
| Signups are rejected with "Zu viele Anfragen" | Rate limiting counts per IP in the container's memory; a restart resets the counters. The IP used is the last entry in `X-Forwarded-For`, which Traefik appends. If another proxy or a CDN sits in front, all visitors land in one counter: then `clientIp()` in `src/lib/rate-limit.ts` must be adjusted. |
