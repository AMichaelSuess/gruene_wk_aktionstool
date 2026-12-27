# Environment variables

The app is configured entirely through environment variables. An annotated template is in [`.env.example`](../.env.example); the setup in Coolify is described in [deployment/coolify-deployment.md](deployment/coolify-deployment.md).

**Build variables:** All `NEXT_PUBLIC_*` variables and `ALLOWED_EMBED_DOMAIN` are embedded at build time. After a change you have to rebuild; in the Docker build they have to be passed as build arguments (declared as `ARG` in the `Dockerfile`).

## Infrastructure

| Variable          | Description                                   | Example                                        |
|-------------------|-----------------------------------------------|------------------------------------------------|
| `DATABASE_URL`    | PostgreSQL connection string                  | `postgresql://user:pass@localhost:5432/dbname` |
| `NEXTAUTH_SECRET` | Key for signing JWTs (min. 32 characters)     | `openssl rand -base64 32`                      |
| `NEXTAUTH_URL`    | Public URL of the app                         | `https://aktionen.gruene-mitte.de`             |
| `AUTH_TRUST_HOST` | Trust proxy headers (behind a reverse proxy)  | `true`                                         |
| `SMTP_HOST`       | SMTP server. Required in production: every login starts with an email | `smtp.example.com`     |
| `SMTP_PORT`       | SMTP port                                     | `587`                                          |
| `SMTP_SECURE`     | TLS from the start of the connection (port 465); otherwise STARTTLS is required, except for a mail catcher on `localhost` | `false`      |
| `SMTP_USER`       | SMTP user name (empty: no login at the mail server)    | `user@example.com`                             |
| `SMTP_PASSWORD`   | SMTP password                                 | *(secret)*                                     |
| `EMAIL_FROM`      | Sender address                                | `aktionen@gruene-mitte.de`                     |
| `EMAIL_FROM_NAME` | Display name of the sender                    | `"Kreisvorstand B90/GRÜNE Berlin-Mitte"`       |
| `CRON_SECRET`     | Bearer token for the cron endpoints (min. 32 characters, otherwise locked) | `openssl rand -hex 32` |
| `ALLOWED_EMBED_DOMAIN` | Domain allowed to embed forms in an iframe, see [embedding.md](embedding.md) | `https://www.gruene-mitte.de` |

## Initial setup

Only for the one-time run of `npm run db:bootstrap` (or `node dist/bootstrap.js` in the container); remove them afterwards.

| Variable                   | Description                            |
|----------------------------|----------------------------------------|
| `BOOTSTRAP_ADMIN_EMAIL`    | Email of the first admin account       |
| `BOOTSTRAP_ADMIN_PASSWORD` | Password (min. 12 characters)          |
| `BOOTSTRAP_ADMIN_NAME`     | Name of the first admin account        |

## Chapter configuration

All of the following variables are **optional**; without them, the values of Berlin-Mitte apply.

Until December 2026 some of these variables had German names (`WAHLKREISE_JSON`, `NEXT_PUBLIC_WAHLKREIS_LABEL…`,
`NEXT_PUBLIC_WAHLKREIS_NUMMERN`, `IMPRESSUM_URL`, `DATENSCHUTZ_STAND`, `AUFSICHT_…`, `DSB_…`). The app still reads
them while the new variable is missing. Existing instances should switch to the new names; the fallback is removed
afterwards.

### Organization

| Variable                      | Description                                     | Example                                    |
|-------------------------------|-------------------------------------------------|--------------------------------------------|
| `NEXT_PUBLIC_ORG_SHORT_NAME`  | Short name: browser tab, email subjects, headers on narrow screens | `B90/GRÜNE Köln`                           |
| `NEXT_PUBLIC_ORG_FULL_NAME`   | Full name: headers, emails, footer, privacy policy | `BÜNDNIS 90/DIE GRÜNEN Köln`               |
| `ORG_LEGAL_NAME`              | Legal name (privacy policy, imprint)            | `BÜNDNIS 90/DIE GRÜNEN Kreisverband Köln`  |
| `ORG_RESPONSIBLE`             | Responsible person or role                      | `Kreisvorstand BÜNDNIS 90/DIE GRÜNEN Köln` |
| `ORG_SUBTITLE`                | Subtitle in email headers                       | `Kreisvorstand`                            |
| `ORG_TEAM_NAMES`              | Signature in emails to volunteers               | `Anna, Ben und Clara`                      |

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
| `GEOCODING_CITY`       | City appended to addresses when geocoding (default: `ADDRESS_CITY`) | `Köln` |
| `NEXT_PUBLIC_MAP_CENTER` | Initial view of the map as `latitude,longitude`          | `"50.9375,6.9603"`   |
| `NEXT_PUBLIC_MAP_ZOOM` | Zoom level of the initial view                             | `13`                 |
| `NEXT_PUBLIC_MAP_TILE_URL` | Tile server of the map, `https` only; the host is added to the CSP automatically (default: `https://tile.openstreetmap.de/{z}/{x}/{y}.png`, FOSSGIS e.V., servers in the EU) | `"https://sgx.geodatenzentrum.de/…/{z}/{y}/{x}.png"` |
| `NEXT_PUBLIC_MAP_ATTRIBUTION` | Attribution below the map (HTML, required by the provider). Adjust it along with a custom tile server | `'© <a href="https://basemap.de">basemap.de</a> / BKG (CC BY 4.0)'` |
| `MAP_TILE_PROVIDER` | Provider of the map tiles, for the privacy policy (default: FOSSGIS e.V.) | `"Bundesamt für Kartographie und Geodäsie (BKG), Frankfurt am Main"` |
| `MAP_TILE_PROVIDER_PRIVACY_URL` | Privacy policy of the tile provider | `"https://www.bkg.bund.de/datenschutz"` |

Whoever switches the tile server also checks whether the section "Übermittlung in Drittländer" of the privacy policy is still correct. A complete example (basemap.de) is in [`.env.example`](../.env.example).

### Districts

| Variable                             | Description | Example |
|--------------------------------------|--------------|----------|
| `DISTRICTS_JSON`                    | JSON array with `{number, name}` per district (`nummer` instead of `number` still works). Without it: the 7 districts of Berlin-Mitte. The numbers must match the values in the Excel import. | `'[{"number":1,"name":"Wahlkreis 1"}]'` |
| `NEXT_PUBLIC_DISTRICT_LABEL`        | Name of the district unit in the UI, messages and Excel files (singular). Default: `Wahlkreis`. Excel imports with the column "Wahlkreis" still work. | `Stadtbezirk` |
| `NEXT_PUBLIC_DISTRICT_LABEL_PLURAL` | Plural. Default: singular + "e" | `Stadtbezirke` |
| `NEXT_PUBLIC_DISTRICT_LABEL_SHORT`  | Short form for filters, action cards and map popups. Default: `WK`, or the custom singular if set | `Stadtbezirk` |
| `NEXT_PUBLIC_DISTRICT_NUMBERS`      | `false` if the districts have no numbers: the UI then shows only names, and the number only sets the order | `false` |

### Appearance

| Variable                 | Description | Example |
|--------------------------|--------------|----------|
| `NEXT_PUBLIC_THEME`      | `brutalist` (default, Grüne CI) or `emerald` (Leipzig OBM campaign 2027), see [design/theming.md](design/theming.md) | `emerald` |
| `NEXT_PUBLIC_HERO_TITLE` | Heading in the campaign header of the home page (`emerald` only) | `"Mach mit im Wahlkampf!"` |
| `NEXT_PUBLIC_HERO_TEXT`  | Text below it (`emerald` only) | `"Jede helfende Hand zählt."` |

### Data protection officer

| Variable          | Description                     | Example                  |
|-------------------|---------------------------------|--------------------------|
| `DPO_NAME`        | Name or organization            | `SCO-CON:SULT`           |
| `DPO_STREET`      | Street and house number         | `Hauptstraße 27`         |
| `DPO_POSTAL_CODE` | Postal code                     | `53604`                  |
| `DPO_CITY`        | City                            | `Bad Honnef`             |
| `DPO_EMAIL`       | Email address                   | `datenschutz@example.de` |
| `DPO_PHONE`       | Phone number                    | `02224/988290`           |
| `DPO_CONTACT_URL` | Contact form instead of email and phone; if it is set, `DPO_EMAIL` and `DPO_PHONE` may be missing | `https://example.org/datenschutz/kontakt/` |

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

### Processors

| Variable                     | Description                               | Example                                           |
|------------------------------|-------------------------------------------|---------------------------------------------------|
| `HOSTING_PROVIDER`           | Hosting provider                          | `Hetzner Online GmbH`                             |
| `HOSTING_ADDRESS`            | Address of the hosting provider           | `Industriestr. 25, 91710 Gunzenhausen`            |
| `HOSTING_LOCATION`           | Server location                           | `Deutschland`                                     |
| `HOSTING_PRIVACY_URL`        | Privacy policy of the host                | `https://www.hetzner.com/de/legal/privacy-policy` |
| `EMAIL_PROVIDER`             | Email service provider                    | `Verdigado eG`                                    |
| `EMAIL_PROVIDER_PRIVACY_URL` | Privacy policy of the email provider      | `https://www.verdigado.com/datenschutz`           |

### Other

| Variable                | Description                            | Example            |
|-------------------------|----------------------------------------|--------------------|
| `PRIVACY_POLICY_DATE`     | Date of the privacy policy             | `März 2026`        |
| `ACCOUNT_DELETION_DATE` | Deletion date for accounts after the campaign | `31. Oktober 2026` |
