# Configuration

| What | Where | Changing it |
|---|---|---|
| Server: database, secrets, mail servers, hosting provider, map tiles | environment variables | restart |
| Chapter: names, contact, imprint, map, theme, district type, data protection officer, … | database, page "Kreisverband" (`/manage/chapter`) | on the page, effective at once |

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
default language, hero texts, district type and whether districts have numbers. While one is empty, the variable of the same setting
counts, under its current name only. Without the variable, a neutral value applies (theme `brutalist`, "Wahlkreis",
numbers shown, German, the general hero texts). There is no neutral value for the data protection officer, the team names and
the date: one of the two sources must have them. The data protection officer is always taken from one source as a whole.

The hero texts have a field per language. If only one is filled in, that text is shown in both. The default language
decides where the language of a person is unknown: emails to people who never chose one, browsers that ask for neither
German nor English, and embedded forms. It and the English hero texts have no variable, only the field on the page.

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
- Settings and addresses are cached for up to 60 seconds.

### Emails

| What | Setting of the chapter | Empty |
|---|---|---|
| Sender name | "Absendername" | not possible |
| Sender address | "Absenderadresse" | `EMAIL_FROM` |
| Replies (Reply-To) | "E-Mail-Adresse für Fragen" | not possible |
| Mail server | "Eigener Mailserver" | the one in `SMTP_*` |

A chapter with its own domain usually wants to send from it. If the mail server of the platform may do that, the sender
address is enough. Otherwise the chapter gets an SMTP profile: its access data are in variables, and the setting
only has the name of the profile, so there is no password in the database. A profile needs a sender address.

| Variable | Description | Example for the profile `LEIPZIG` |
|---|---|---|
| `SMTP_PROFILE_<NAME>_HOST` | Mail server | `SMTP_PROFILE_LEIPZIG_HOST=smtp.example.org` |
| `…_USER`, `…_PASSWORD` | Login at the mail server | |
| `…_PROVIDER`, `…_PROVIDER_PRIVACY_URL` | Named in the privacy policy of the chapter, instead of `EMAIL_PROVIDER` | `Mail eG` |
| `…_PORT`, `…_SECURE` | Optional, like `SMTP_PORT` and `SMTP_SECURE` | `587`, `false` |

The name has capital letters and digits only. An incomplete profile stops the start. If a chapter names one that isn't
set, its emails fail; they never go through another mail server. The log names such a chapter at the start.

### Who may change the settings

Only platform admins: admins with an additional right that is given on the server, never in the app.

```bash
npm run db:platform-admin -- first.last@example.org             # local
node dist/platform-admin.js first.last@example.org              # in the container
node dist/platform-admin.js first.last@example.org --remove
```

The bootstrap script gives it to the admin it creates. Other admins don't see the page, and can't change the account of
a platform admin.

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
| `EMAIL_FROM`      | Sender address of chapters without their own. Required in production; the sender name is a setting of the chapter | `aktionen@gruene-mitte.de`                     |
| `SMTP_PROFILE_…`  | Mail servers of single chapters, optional, see [Emails](#emails) | |
| `CRON_SECRET`     | Bearer token for the cron endpoints (min. 32 characters, otherwise locked) | `openssl rand -hex 32` |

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
| `NEXT_PUBLIC_HERO_TITLE` | German heading in the campaign header of the home page (`emerald` only), optional | `"Mach mit im Wahlkampf!"` |
| `NEXT_PUBLIC_HERO_TEXT`  | Text below it (`emerald` only), optional | `"Jede helfende Hand zählt."` |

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
