# Release with the English database names

The migration `prisma/migrations/20261222120000_rename_schema_to_english` renames the
German tables, columns, enum types and enum values to English (`aktionen` → `actions`,
`AKTIV` → `ACTIVE`, …). It only renames: no row, value or enum position changes. Unlike
earlier migrations, an image built before it cannot run on the migrated database, and
the migrated image cannot run on the old one. This release therefore follows the steps
below instead of the usual "Backup Now, then deploy".

The same release brings a second migration,
`prisma/migrations/20261222130000_translate_email_log_status`. It translates the stored
values of `email_logs.status` (`GESENDET` → `SENT`, `FEHLER: …` → `FAILED: …`,
`ABMELDUNG: …` → `UNSUBSCRIBED: …`, and the fallback error text `Unbekannter Fehler` →
`Unknown error`). It changes values, not names, so it runs after the
fingerprint comparison of the rename: row counts stay the same, the checksum of
`email_logs` changes.

Placeholders: `<SERVER>` is the Coolify server as used for SSH, `<PG>` the name of the
Postgres container (`docker ps` on the server, the name contains the UUID of the
database resource), `<USER>` and `<DB>` the database user and name from Coolify.

## 1. Rehearse on a copy (on the server)

The database holds personal data of volunteers, so the copy stays on the server. The
commands run on your own machine, from the repository root, and send the SQL files
over SSH. Only table oids, row counts and checksums come back.

```bash
PSQL="docker exec -i <PG> psql -U <USER> -v ON_ERROR_STOP=1"

# Copy of the production database, inside the same Postgres container
ssh <SERVER> "docker exec <PG> createdb -U <USER> <DB>_rehearsal"
ssh <SERVER> "docker exec <PG> sh -c 'pg_dump -U <USER> <DB> | psql -q -U <USER> <DB>_rehearsal'"

# Fingerprint, migration, fingerprint
ssh <SERVER> "$PSQL -d <DB>_rehearsal -At -F '|'" < prisma/fingerprint.sql | cut -d'|' -f1-3 > before.txt
ssh <SERVER> "$PSQL -d <DB>_rehearsal -q" < prisma/migrations/20261222120000_rename_schema_to_english/migration.sql
ssh <SERVER> "$PSQL -d <DB>_rehearsal -At -F '|'" < prisma/fingerprint.sql | cut -d'|' -f1-3 > after.txt
diff before.txt after.txt && echo "fingerprint identical"
```

The migration must run without an error and `diff` must print nothing. Then translate the
email log status and count the values by prefix (no addresses or names leave the
server):

```bash
STATUS="SELECT split_part(status, ':', 1), count(*) FROM email_logs GROUP BY 1 ORDER BY 1"
ssh <SERVER> "$PSQL -d <DB>_rehearsal -At -c \"$STATUS\""
ssh <SERVER> "$PSQL -d <DB>_rehearsal -q" < prisma/migrations/20261222130000_translate_email_log_status/migration.sql
ssh <SERVER> "$PSQL -d <DB>_rehearsal -At -c \"$STATUS\""
```

Before: only `ABMELDUNG`, `FEHLER` and `GESENDET`; after: only `FAILED`, `SENT` and
`UNSUBSCRIBED`, with the same counts. Then compare the structure of the copy with
`schema.prisma`, through the SSH tunnel from
[coolify-deployment.md, section 12](coolify-deployment.md#12-database-access-and-backups).
It reads the schema only, no data:

```bash
DATABASE_URL="postgresql://<USER>:<PASSWORD>@localhost:5440/<DB>_rehearsal" npx prisma migrate diff \
  --from-config-datasource \
  --to-schema prisma/schema.prisma --script --exit-code
```

Expected: `-- This is an empty migration.` and exit code 0.

Test the rollback on the same copy as well. It translates the status back as well, so
the fingerprint must match `before.txt` again:

```bash
ssh <SERVER> "$PSQL -d <DB>_rehearsal -q" < docs/deployment/rename-migration-rollback.sql
ssh <SERVER> "$PSQL -d <DB>_rehearsal -At -F '|'" < prisma/fingerprint.sql | cut -d'|' -f1-3 | diff before.txt - && echo "rollback identical"
```

Remove the copy afterwards:

```bash
ssh <SERVER> "docker exec <PG> dropdb -U <USER> <DB>_rehearsal"
rm before.txt after.txt
```

## 2. Deploy

1. **Choose a quiet time:** no evening with many signups, and not around the cron jobs
   (`send-reminders` 17:00 UTC, `daily-summary` 19:00 UTC, `cleanup-signups` on the
   hour). Pick e.g. a weekday morning, a few minutes after the full hour.
2. **Backup:** Coolify → database → **Backups** → **Backup Now**, and wait until it is
   listed as successful.
3. **Fingerprint of production** (for the comparison afterwards):

   ```bash
   ssh <SERVER> "$PSQL -d <DB> -At -F '|'" < prisma/fingerprint.sql | cut -d'|' -f1-3 > before.txt
   ```

4. **Deploy** as described in
   [coolify-deployment.md, section 10](coolify-deployment.md#10-deploying-updates). The
   migration runs when the new container starts.

   Between the migration and the moment Coolify stops the old container (usually less
   than a minute, until the health check of the new one passes), the old container still
   serves requests and fails on the renamed tables. Anyone who signs up in that window
   gets an error message and can simply try again; a failed request writes nothing.

5. **Check:**
   - Container log: `Applying migration 20261222120000_rename_schema_to_english`,
     `Applying migration 20261222130000_translate_email_log_status` and
     `All migrations have been successfully applied`
   - `curl https://<DOMAIN>/api/health`
   - Fingerprint: the same command as in step 3 into `after.txt`, then
     `diff before.txt after.txt`. Row counts may differ only if someone signed up or the
     hourly cleanup ran in the meantime; checksums of tables nobody wrote to must match,
     except `email_logs`, whose status values were translated.
   - Quick round: home page, sign-up form, login, action list, statistics, Excel export

## 3. Rollback

> The script below only works while these two migrations are the newest ones. If the release also contains later
> migrations, restore the backup instead: see
> [Release with the settings in the database](coolify-deployment.md#release-with-the-settings-in-the-database).

An older image does not start against the renamed database: it looks for `aktionen`,
`AKTIV` etc. Its cron jobs would also miss the English `SENT` entries and mail
reminders a second time. Instead of restoring the backup (which loses every signup since
then), rename back:

1. Stop the application in Coolify
2. `ssh <SERVER> "$PSQL -d <DB> -q" < docs/deployment/rename-migration-rollback.sql`

   It translates the email log status back, renames everything back and removes both
   migrations from `_prisma_migrations`, so a later deploy of the new image applies them
   again.
3. Start the previous image (Coolify → **Rollback**) or deploy the revert

Restore the backup only if the rollback script fails.
