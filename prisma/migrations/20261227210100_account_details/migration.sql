-- Contact details for the prefilled signup form, and when someone was told that
-- their inactive account will be deleted.
ALTER TABLE "users"
  ADD COLUMN "firstName" TEXT,
  ADD COLUMN "lastName" TEXT,
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "signalName" TEXT,
  ADD COLUMN "deletionNoticeSentAt" TIMESTAMPTZ(3),
  ADD COLUMN "deletionReminderSentAt" TIMESTAMPTZ(3);

-- Split at the last space, like splitName() in src/lib/person-name.ts. People
-- can correct it. Anonymized accounts have no name to split.
UPDATE "users"
SET
  "firstName" = regexp_replace(btrim("name"), '\s+\S+$', ''),
  "lastName" = substring(btrim("name") FROM '\s(\S+)$')
WHERE "email" NOT LIKE '%@geloescht.invalid';
