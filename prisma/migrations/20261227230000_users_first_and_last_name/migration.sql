-- First and last name become the only stored names of an account, like in
-- "signups"; the full name is built from them (src/lib/person-name.ts).
-- data loss reviewed: "name" only repeats "firstName" and "lastName", which are filled in here where they are missing

-- Anonymized accounts keep their placeholder in one piece
UPDATE "users"
SET "firstName" = "name", "lastName" = NULL
WHERE "email" LIKE '%@geloescht.invalid';

-- Accounts from the setup scripts have only the full name. Split at the last
-- space, like splitName() in src/lib/person-name.ts
UPDATE "users"
SET
  "firstName" = regexp_replace(btrim("name"), '\s+\S+$', ''),
  "lastName" = substring(btrim("name") FROM '\s(\S+)$')
WHERE "firstName" IS NULL;

ALTER TABLE "users"
  ALTER COLUMN "firstName" SET NOT NULL,
  DROP COLUMN "name";
