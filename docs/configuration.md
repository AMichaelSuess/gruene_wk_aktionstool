# Configuration

| What | Where | Changing it |
|---|---|---|
| Server: database, secrets, mail server and sender address | environment variables | restart |
| Platform: operator, hosting and email provider, map tiles | code: `src/lib/platform-config.ts`, `src/lib/map-config.ts` | release |
| Chapter: names, contact, imprint, city, theme, districts, data protection officer, addresses, status, … | database, its page under "Kreisverbände" (`/manage/platform`) | on the page, effective at once |

Nothing is baked into the build: the same image runs for every chapter. An annotated template of the variables is in [`.env.example`](../.env.example); the setup in Coolify is described in [deployment/coolify-deployment.md](deployment/coolify-deployment.md).

## The first start

A new database has no chapter that works yet. The migrations create the first one as an empty draft (`DRAFT`), because
existing teams and actions have to belong to one. The first start fills it in with the values in
[`src/lib/first-chapter.ts`](../src/lib/first-chapter.ts) and sets it to `LIVE`. From then on the database counts:

- Existing settings are never overwritten. A change in the file has no effect on a database that has its chapter.
- `NEXTAUTH_URL` becomes the address of the chapter, see [Addresses](#addresses).
- The districts in the file are created, with one team each, unless the database already has districts or teams.
- `ADMIN_EMAIL` becomes the first admin, see [The first admin](#the-first-admin).

Somebody else who runs the app with a database of their own puts their own chapter into this file before the first start,
and their providers into the files under [Platform](#platform).

If a chapter that is live or archived lacks a required setting, a production server doesn't start, and neither does it
without the variables it needs. The log lists every problem (`Configuration incomplete`). The container checks this before
it runs the migrations, so the database is still untouched and the previous version can keep running. Check your own
machine with `npm run db:check-settings`.

### The first admin

While no admin has a password, every start creates the account for `ADMIN_EMAIL`, if there is none yet, and emails it an
invitation: a link to choose a password, valid for 7 days. The person is an admin of the first chapter and a platform admin,
and enters their name under "Mein Konto".

- **The email doesn't arrive, or the link has expired:** restart the app, and a new one is sent. The earlier link stops working.
- **The address was wrong:** correct the variable and restart. The invitation moves to the new address.
- **The mail server doesn't work yet:** `node dist/login-link.js <email> --reset-password` prints a password and a link.

As soon as an admin has a password, the variable has no effect any more and can be removed.

### Settings that may stay empty

| Setting | While it is empty |
|---|---|
| Design | `brutalist` |
| Default language | German |
| District type | "Wahlkreis" |
| Whether districts have numbers | numbers are shown |
| Phone number, email address or contact form of the data protection officer | not shown; one of the last two is required |
| Websites that may embed the sign-up form | none |

These values are neutral. A chapter never gets a value of another one.

The default language decides where the language of a person is unknown: emails to people who never chose one, browsers that
ask for neither German nor English, and embedded forms.

The texts in the campaign header belong to the theme, not to the chapter: `src/lib/theme-texts.ts` has them per
language, and a language without a translation shows the German one. Another campaign gets a
[theme of its own](design/theming.md#4-adding-a-theme).

### Addresses

Each chapter has its own domain, and the host name of a request decides which chapter it belongs to. The domains are in
the table `chapter_domains`:

- One domain of a chapter is the primary one. All links in emails and calendar entries use it, and the others redirect to
  it, so old links keep working after a change.
- The first start takes the address of the first chapter from `NEXTAUTH_URL`. After that the variable has no effect; the
  log says so, and it can be removed.
- A host name that isn't in the table gets the answer 404. Only `/api/health` and `/api/cron/*` answer at every address:
  the server calls them itself, via `localhost`.
- Only the `Host` header counts, never `X-Forwarded-Host`: a visitor can send any value in it.
- Links start with `https://`, except for `localhost` and names below it such as `leipzig.localhost:3200`.
- Settings and addresses are cached for up to 60 seconds. A change on the pages counts at once.
- Addresses are managed on the page "Kreisverbände". How to set one up on the server:
  [coolify-deployment.md](deployment/coolify-deployment.md#adding-a-chapter-or-an-address).

### Several chapters

The page "Kreisverbände" lists all chapters, with the buttons to manage one, take it live, archive it or open it again.
"Verwalten" opens its settings and addresses, one form with one button to save. A new one is a draft. "Entwurf speichern"
accepts a draft that is not finished; "Live schalten" needs every field marked with * (required settings, an address,
a district).

After that, a platform admin switches to it under "Meine Kreisverbände" and invites its first admins under "Benutzer*innen".

| Status | Meaning |
|---|---|
| `DRAFT` ("Entwurf") | Its address answers 404 |
| `LIVE` | In use |
| `ARCHIVED` ("Archiviert") | No signups, no logins, no reminders and summaries. Links to unsubscribe and "Konto behalten", the privacy policy and the imprint still work, and signups are deleted after the usual time. All other pages lead to one that says it is closed. Can be opened again |

A chapter can only be archived when it has no coming actions left, and not from its own address. Deleting one for good
is only possible on the server, see `npm run db:delete-chapter`:

```bash
npm run db:delete-chapter -- musterstadt.example.org             # local: says what would be deleted
node dist/delete-chapter.js musterstadt.example.org --confirm    # in the container
```

It deletes drafts and archived chapters with all their data, and the accounts that belong to no other chapter. The first
chapter can't be deleted.

### Emails

| What | Where it comes from |
|---|---|
| Sender name | the chapter, "Absendername" |
| Replies (Reply-To) | the chapter, "E-Mail-Adresse für Fragen" |
| Sender address | the server, `EMAIL_FROM` |
| Mail server | the server, `SMTP_*` |

All chapters share the mail server and the sender address, so a new one needs no access data and no change to its DNS.
Emails that can't be delivered come back to the mailbox of `EMAIL_FROM`.

### Map

"Stadt für die Suche nach Adressen" is the only setting: it is added to every address that is looked up, and the map
shows this city while there are no actions on it. Saving a new city looks it up at Nominatim and shows which place was
found, because another one may have the same name. The size of the city decides the zoom level. A city that can't be
found isn't saved.

### Districts

One line per district, `1 Zentrum`. The number says which one is meant: the same number with another name renames it, and
the same name with a new number changes the number. One that teams, actions or statistics belong to can't be removed.

### Who may change the settings

Only platform admins. Who is one is changed on the server, never in the app; all other platform admins get an email
about every change.

```bash
npm run db:platform-admin -- first.last@example.org             # local
node dist/platform-admin.js first.last@example.org              # in the container
node dist/platform-admin.js first.last@example.org --remove
node dist/platform-admin.js first.last@example.org --new-address new@example.org
```

A platform admin is automatically an admin of every chapter, with access to all its data. The right belongs to the account,
not to a chapter:

- **To add someone,** they need an account with a password. If they have none, invite them as an admin of any chapter first.
- **Chapters can't change them.** Nobody can edit, deactivate or remove a platform admin in the app. "Benutzer*innen" shows
  them to experts and admins in a list of their own, because they can see the data of the chapter.
- **Memberships** they had stay stored without effect. After `--remove` they count again. Someone without any loses the
  account with the right; the script asks for `--delete-account` then.
- **The last one** can't be removed.
- **The page "Plattform-Admins"** lists them. Other admins see neither this page nor "Kreisverbände".

The first admin of a new server is one, see [The first admin](#the-first-admin).

## Server

| Variable          | Description                                   | Example                                        |
|-------------------|-----------------------------------------------|------------------------------------------------|
| `DATABASE_URL`    | PostgreSQL connection string                  | `postgresql://user:pass@localhost:5432/dbname` |
| `NEXTAUTH_SECRET` | Key for signing JWTs (min. 32 characters)     | `openssl rand -base64 32`                      |
| `NEXTAUTH_URL`    | Only for the first start: address of the first chapter, see [Addresses](#addresses). If its host name starts with `staging.`, every page and email is marked as coming from a test system | `https://aktionen.gruene-mitte.de`             |
| `ADMIN_EMAIL`     | Only for a new database: address of [the first admin](#the-first-admin) | `admin@example.org` |
| `SMTP_HOST`       | SMTP server. Required in production: every login starts with an email | `smtp.example.com`     |
| `SMTP_PORT`       | Optional, default `587`                       | `465`                                          |
| `SMTP_SECURE`     | Optional. `true`: TLS from the start of the connection (port 465); otherwise STARTTLS is required, except for a mail catcher on `localhost` | `false`      |
| `SMTP_USER`       | SMTP user name (empty: no login at the mail server)    | `user@example.com`                             |
| `SMTP_PASSWORD`   | SMTP password                                 | *(secret)*                                     |
| `EMAIL_FROM`      | Sender address of all chapters. Required in production; the sender name is a setting of the chapter | `aktionen@gruene-mitte.de`                     |
| `CRON_SECRET`     | Bearer token for the cron endpoints (min. 32 characters, otherwise locked) | `openssl rand -hex 32` |
| `LOG_LEVEL`       | Optional: lowest level in the log, `debug`, `info`, `warn` or `error` (default `info`), see [logging.md](implementation/logging.md) | `info` |

## Platform

The companies that process the data are the same on every server, and the privacy policies of all chapters name them, so
they are in the code and not in variables:

| What | File |
|---|---|
| Operator, hosting provider, email provider | `PLATFORM` in [`src/lib/platform-config.ts`](../src/lib/platform-config.ts) |
| Tile server of the map and its attribution (HTML, required by the provider) | [`src/lib/map-config.ts`](../src/lib/map-config.ts) |

Whoever changes one of them also reads the privacy policy in both languages: the text around it has to fit, and the name of
the map service is written there.

### Operator

Who runs the server for all chapters. The privacy policy of every chapter names it as its processor, except for the chapter
whose "Rechtlicher Name" is exactly the name of the operator: it runs the app itself.

### Map tiles

`https` only; the host is added to the CSP automatically. Whoever switches the tile server also changes
`mapTileProviderPrivacyUrl` in `platform-config.ts`, and checks whether the section "Übermittlung in Drittländer" of the
privacy policy is still correct. An alternative is basemap.de (BKG, Germany only):
`https://sgx.geodatenzentrum.de/wmts_basemapde/tile/1.0.0/de_basemapde_web_raster_farbe/default/GLOBAL_WEBMERCATOR/{z}/{y}/{x}.png`.
