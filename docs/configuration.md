# Configuration

| What | Where | Changing it |
|---|---|---|
| Server: database, secrets, mail server and sender address, hosting provider, map tiles | environment variables | restart |
| Chapter: names, contact, imprint, city, theme, districts, data protection officer, addresses, status, … | database, its page under "Kreisverbände" (`/manage/platform`) | on the page, effective at once |

Nothing is baked into the build: the same image runs for every chapter. An annotated template of all variables is in [`.env.example`](../.env.example); the setup in Coolify is described in [deployment/coolify-deployment.md](deployment/coolify-deployment.md).

## The first start

A new or updated instance has no settings in the database yet. The first start copies them from the variables under
[Chapter settings](#chapter-settings) into the database. From then on the database counts:

- The migrations create the chapter without settings (status `DRAFT`), because existing teams and actions have to
  belong to one. The start fills it in and sets it to `LIVE`.
- Existing settings are never overwritten, whatever the variables say.
- A variable that is changed later has no effect. The log names it at every start (`These variables differ from the
  settings in the database …`), without its value. The variables can be removed after the import.
- A setting that is empty in the database uses the platform default, see below.
- `NEXTAUTH_URL` becomes the address of the chapter, see [Addresses](#addresses).

If a required value is missing or unreadable, a production server doesn't start. The log lists every problem
(`Configuration incomplete`). The container checks this before it runs the migrations, so the database is still
untouched and the previous version can keep running. Check the local `.env` with `npm run db:check-settings`.

### Platform defaults

These settings may stay empty in the database: data protection officer, team names, date of the privacy policy, theme,
default language, district type and whether districts have numbers. While one is empty, the variable of the same setting
counts, under its current name only. Without the variable, a neutral value applies (theme `brutalist`, "Wahlkreis",
numbers shown, German). There is no neutral value for the data protection officer, the team names and
the date: one of the two sources must have them. The data protection officer is always taken from one source as a whole.

The default language
decides where the language of a person is unknown: emails to people who never chose one, browsers that ask for neither
German nor English, and embedded forms. It has no variable, only the field on the page.

The texts in the campaign header belong to the theme, not to the chapter: `src/lib/theme-texts.ts` has them per
language, and a language without a translation shows the German one. Another campaign gets a
[theme of its own](design/theming.md#4-adding-a-theme).

An unreadable platform default (e.g. `NEXT_PUBLIC_THEME=emerlad`) stops the start as well.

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
a district) and, as soon as there are two live chapters, the [operator](#operator).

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
found isn't saved. For the first chapter, the place comes from the variables under [Map and geocoding](#map-and-geocoding).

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

The bootstrap script makes the admin it creates a platform admin if there is none yet.

## Server

| Variable          | Description                                   | Example                                        |
|-------------------|-----------------------------------------------|------------------------------------------------|
| `DATABASE_URL`    | PostgreSQL connection string                  | `postgresql://user:pass@localhost:5432/dbname` |
| `NEXTAUTH_SECRET` | Key for signing JWTs (min. 32 characters)     | `openssl rand -base64 32`                      |
| `NEXTAUTH_URL`    | Only for the first start: address of the first chapter, see [Addresses](#addresses). If its host name starts with `staging.`, every page and email is marked as coming from a test system | `https://aktionen.gruene-mitte.de`             |
| `SMTP_HOST`       | SMTP server. Required in production: every login starts with an email | `smtp.example.com`     |
| `SMTP_PORT`       | SMTP port                                     | `587`                                          |
| `SMTP_SECURE`     | TLS from the start of the connection (port 465); otherwise STARTTLS is required, except for a mail catcher on `localhost` | `false`      |
| `SMTP_USER`       | SMTP user name (empty: no login at the mail server)    | `user@example.com`                             |
| `SMTP_PASSWORD`   | SMTP password                                 | *(secret)*                                     |
| `EMAIL_FROM`      | Sender address of all chapters. Required in production; the sender name is a setting of the chapter | `aktionen@gruene-mitte.de`                     |
| `CRON_SECRET`     | Bearer token for the cron endpoints (min. 32 characters, otherwise locked) | `openssl rand -hex 32` |
| `LOG_LEVEL`       | Optional: lowest level in the log, `debug`, `info`, `warn` or `error` (default `info`), see [logging.md](implementation/logging.md) | `info` |

### Processors

Required in production: the privacy policy names them.

| Variable                     | Description                               | Example                                           |
|------------------------------|-------------------------------------------|---------------------------------------------------|
| `HOSTING_PROVIDER`           | Hosting provider                          | `Hetzner Online GmbH`                             |
| `HOSTING_ADDRESS`            | Address of the hosting provider           | `Industriestr. 25, 91710 Gunzenhausen`            |
| `HOSTING_LOCATION`           | Server location                           | `Deutschland`                                     |
| `HOSTING_PRIVACY_URL`        | Privacy policy of the host                | `https://www.hetzner.com/de/legal/privacy-policy` |
| `EMAIL_PROVIDER`             | Email service provider                    | `Verdigado eG`                                    |
| `EMAIL_PROVIDER_PRIVACY_URL` | Privacy policy of the email provider      | `https://www.verdigado.com/datenschutz`           |

### Operator

Who runs the server for several chapters. Optional with one chapter; without it, a second one can't go live.

| Variable | Description | Example |
|---|---|---|
| `OPERATOR_NAME` | Legal name | `BÜNDNIS 90/DIE GRÜNEN Kreisverband Leipzig` |
| `OPERATOR_ADDRESS` | Address | `Hohe Straße 58, 04107 Leipzig` |

The privacy policy of every chapter names the operator as its processor, except for the chapter whose "Rechtlicher Name" is exactly
`OPERATOR_NAME`: it runs the app itself. If only one of the two is set, the server doesn't start.

### Map tiles

Optional. The attribution is HTML and therefore never comes from the database.

| Variable | Description | Example |
|---|---|---|
| `NEXT_PUBLIC_MAP_TILE_URL` | Tile server of the map, `https` only; the host is added to the CSP automatically (default: `https://tile.openstreetmap.de/{z}/{x}/{y}.png`, FOSSGIS e.V., servers in the EU) | `"https://sgx.geodatenzentrum.de/…/{z}/{y}/{x}.png"` |
| `NEXT_PUBLIC_MAP_ATTRIBUTION` | Attribution below the map (HTML, required by the provider). Adjust it along with a custom tile server | `'© <a href="https://basemap.de">basemap.de</a> / BKG (CC BY 4.0)'` |
| `MAP_TILE_PROVIDER` | Provider of the map tiles, for the privacy policy (default: FOSSGIS e.V., named in the language of the page; an own value is shown as entered) | `"Bundesamt für Kartographie und Geodäsie (BKG), Frankfurt am Main"` |
| `MAP_TILE_PROVIDER_PRIVACY_URL` | Privacy policy of the tile provider | `"https://www.bkg.bund.de/datenschutz"` |

Whoever switches the tile server also checks whether the section "Übermittlung in Drittländer" of the privacy policy is still correct. A complete example (basemap.de) is in [`.env.example`](../.env.example).


## Initial setup

Only for the one-time run of `npm run db:bootstrap` (or `node dist/bootstrap.js` in the container); remove them afterwards.

| Variable                   | Description                            |
|----------------------------|----------------------------------------|
| `BOOTSTRAP_ADMIN_EMAIL`    | Email of the first admin account       |
| `BOOTSTRAP_ADMIN_PASSWORD` | Password (min. 12 characters)          |
| `BOOTSTRAP_ADMIN_NAME`     | Name of the first admin account        |
| `DISTRICTS_JSON`           | JSON array with `{number, name}` per district (`nummer` instead of `number` still works), e.g. `'[{"number":1,"name":"Wahlkreis 1"}]'`. Required. The numbers must match the values in the Excel import. The seed reads it too; without it, it creates the 7 districts of Berlin-Mitte |

## Chapter settings

Read only by the [first start](#the-first-start), and as [platform defaults](#platform-defaults). All of them are
required unless marked as optional.

Until December 2026 some of these variables had German names (`WAHLKREISE_JSON`, `NEXT_PUBLIC_WAHLKREIS_LABEL…`,
`NEXT_PUBLIC_WAHLKREIS_NUMMERN`, `IMPRESSUM_URL`, `DATENSCHUTZ_STAND`, `AUFSICHT_…`, `DSB_…`). The import still reads
them while the new variable is missing; as platform defaults they don't count. The code for them can go once the
production instance has imported its settings.

### Organization

| Variable                      | Description                                     | Example                                    |
|-------------------------------|-------------------------------------------------|--------------------------------------------|
| `NEXT_PUBLIC_ORG_SHORT_NAME`  | Short name: browser tab, email subjects, headers on narrow screens | `B90/GRÜNE Köln`                           |
| `NEXT_PUBLIC_ORG_FULL_NAME`   | Full name: headers, emails, footer, privacy policy | `BÜNDNIS 90/DIE GRÜNEN Köln`               |
| `ORG_LEGAL_NAME`              | Legal name (privacy policy, imprint)            | `BÜNDNIS 90/DIE GRÜNEN Kreisverband Köln`  |
| `ORG_RESPONSIBLE`             | Responsible person or role                      | `Kreisvorstand BÜNDNIS 90/DIE GRÜNEN Köln` |
| `ORG_SUBTITLE`                | Subtitle in email headers                       | `Kreisvorstand`                            |
| `ORG_TEAM_NAMES`              | Signature in emails to volunteers               | `Anna, Ben und Clara`                      |
| `EMAIL_FROM_NAME`             | Sender name of all emails                       | `BÜNDNIS 90/DIE GRÜNEN Köln`               |

### Contact and address

| Variable              | Description               | Example                             |
|-----------------------|---------------------------|-------------------------------------|
| `CONTACT_EMAIL`       | Contact address           | `info@gruene-koeln.de`              |
| `WEBSITE_URL`         | Website of the chapter    | `www.gruene-koeln.de`               |
| `IMPRINT_URL`       | Link to the imprint       | `https://gruene-koeln.de/impressum` |
| `ADDRESS_STREET`      | Street and house number   | `Mauritiuswall 1`                   |
| `ADDRESS_POSTAL_CODE` | Postal code               | `50676`                             |
| `ADDRESS_CITY`        | City                      | `Köln`                              |

### Map and geocoding

| Variable               | Description                                                | Example              |
|------------------------|------------------------------------------------------------|----------------------|
| `GEOCODING_CITY`       | City appended to addresses when geocoding (optional, default: `ADDRESS_CITY`) | `Köln` |
| `NEXT_PUBLIC_MAP_CENTER` | Initial view of the map as `latitude,longitude`          | `"50.9375,6.9603"`   |
| `NEXT_PUBLIC_MAP_ZOOM` | Zoom level of the initial view                             | `13`                 |

### Districts

| Variable                             | Description | Example |
|--------------------------------------|--------------|----------|
| `NEXT_PUBLIC_DISTRICT_LABEL`        | Name of the district unit in the UI, messages and Excel files (singular), optional. `Wahlkreis` (default) or `Stadtbezirk`: any other label stops the start, because it needs a new district type in the code. Excel imports accept the column under both names. | `Stadtbezirk` |
| `NEXT_PUBLIC_DISTRICT_LABEL_PLURAL` | Plural, optional. Must fit the singular | `Stadtbezirke` |
| `NEXT_PUBLIC_DISTRICT_LABEL_SHORT`  | Short form for filters, action cards and map popups, optional. Must fit the singular (`WK` or `Stadtbezirk`) | `Stadtbezirk` |
| `NEXT_PUBLIC_DISTRICT_NUMBERS`      | Optional. `false` if the districts have no numbers: the UI then shows only names, and the number only sets the order | `false` |

### Appearance

| Variable                 | Description | Example |
|--------------------------|--------------|----------|
| `NEXT_PUBLIC_THEME`      | Optional. `brutalist` (default, Grüne CI) or `emerald` (Leipzig OBM campaign 2027), see [design/theming.md](design/theming.md) | `emerald` |

### Data protection officer

| Variable          | Description                     | Example                  |
|-------------------|---------------------------------|--------------------------|
| `DPO_NAME`        | Name or organization            | `SCO-CON:SULT`           |
| `DPO_STREET`      | Street and house number         | `Hauptstraße 27`         |
| `DPO_POSTAL_CODE` | Postal code                     | `53604`                  |
| `DPO_CITY`        | City                            | `Bad Honnef`             |
| `DPO_EMAIL`       | Email address                   | `datenschutz@example.de` |
| `DPO_PHONE`       | Phone number                    | `02224/988290`           |
| `DPO_CONTACT_URL` | Contact form, optional. If it is set, `DPO_EMAIL` may be missing. `DPO_PHONE` is always optional | `https://example.org/datenschutz/kontakt/` |

### Supervisory authority

| Variable               | Description           | Example                                         |
|------------------------|-----------------------|-------------------------------------------------|
| `SUPERVISORY_AUTHORITY_NAME`        | Name of the authority | `LfDI Baden-Württemberg`                        |
| `SUPERVISORY_AUTHORITY_STREET`      | Street and house number | `Lautenschlagerstr. 20`                       |
| `SUPERVISORY_AUTHORITY_POSTAL_CODE` | Postal code           | `70173`                                         |
| `SUPERVISORY_AUTHORITY_CITY`        | City                  | `Stuttgart`                                     |
| `SUPERVISORY_AUTHORITY_PHONE`       | Phone number          | `0711 / 615541-0`                               |
| `SUPERVISORY_AUTHORITY_EMAIL`       | Email address         | `poststelle@lfdi.bwl.de`                        |
| `SUPERVISORY_AUTHORITY_URL`         | Website               | `https://www.baden-wuerttemberg.datenschutz.de` |

### Other

| Variable                | Description                            | Example            |
|-------------------------|----------------------------------------|--------------------|
| `PRIVACY_POLICY_DATE`   | Month of the privacy policy, `Oktober 2026` or `2026-10` | `März 2026` |
| `ALLOWED_EMBED_DOMAIN`  | Optional. Websites that may embed the signup form, separated by spaces, see [embedding.md](embedding.md) | `https://www.gruene-koeln.de` |
