-- All IDs become UUIDs, like the ones of the chapters: an ID from another chapter must
-- not only be refused but also impossible to guess.
--
-- The new ID is calculated from the old one, so every reference gets the same value as
-- the row it points to, without a mapping table, and links with an old ID can still be
-- resolved: legacyUuid() in src/lib/legacy-ids.ts is the same formula. It is a UUID of
-- version 8 ("own format"), new rows get version 7.
--
-- The columns change their type in place. Nothing is dropped but the foreign keys, which
-- are created again at the end and so check every reference.
BEGIN;

CREATE FUNCTION pg_temp.legacy_uuid(old_id text) RETURNS uuid LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT (substr(h, 1, 12) || '8' || substr(h, 14, 3) || 'a' || substr(h, 18, 15))::uuid
  FROM (SELECT md5(old_id) AS h) AS hash
$$;

ALTER TABLE "teams" DROP CONSTRAINT "teams_districtId_fkey";
ALTER TABLE "user_teams" DROP CONSTRAINT "user_teams_userId_fkey";
ALTER TABLE "user_teams" DROP CONSTRAINT "user_teams_teamId_fkey";
ALTER TABLE "actions" DROP CONSTRAINT "actions_districtId_fkey";
ALTER TABLE "actions" DROP CONSTRAINT "actions_createdById_fkey";
ALTER TABLE "action_teams" DROP CONSTRAINT "action_teams_actionId_fkey";
ALTER TABLE "action_teams" DROP CONSTRAINT "action_teams_teamId_fkey";
ALTER TABLE "signups" DROP CONSTRAINT "signups_actionId_fkey";
ALTER TABLE "email_logs" DROP CONSTRAINT "email_logs_actionId_fkey";
ALTER TABLE "action_statistics" DROP CONSTRAINT "action_statistics_actionId_fkey";
ALTER TABLE "action_statistics" DROP CONSTRAINT "action_statistics_districtId_fkey";
ALTER TABLE "action_statistic_teams" DROP CONSTRAINT "action_statistic_teams_statisticId_fkey";
ALTER TABLE "action_statistic_teams" DROP CONSTRAINT "action_statistic_teams_teamId_fkey";
ALTER TABLE "password_tokens" DROP CONSTRAINT "password_tokens_userId_fkey";

-- The old ID of an action stays: calendar files have used it as the ID of the entry
ALTER TABLE "actions" ADD COLUMN "legacyId" TEXT;
UPDATE "actions" SET "legacyId" = "id";
CREATE UNIQUE INDEX "actions_legacyId_key" ON "actions"("legacyId");

ALTER TABLE "users"
  ALTER COLUMN "id" TYPE UUID USING pg_temp.legacy_uuid("id");
ALTER TABLE "teams"
  ALTER COLUMN "id" TYPE UUID USING pg_temp.legacy_uuid("id"),
  ALTER COLUMN "districtId" TYPE UUID USING pg_temp.legacy_uuid("districtId");
ALTER TABLE "user_teams"
  ALTER COLUMN "userId" TYPE UUID USING pg_temp.legacy_uuid("userId"),
  ALTER COLUMN "teamId" TYPE UUID USING pg_temp.legacy_uuid("teamId");
ALTER TABLE "districts"
  ALTER COLUMN "id" TYPE UUID USING pg_temp.legacy_uuid("id");
ALTER TABLE "actions"
  ALTER COLUMN "id" TYPE UUID USING pg_temp.legacy_uuid("id"),
  ALTER COLUMN "districtId" TYPE UUID USING pg_temp.legacy_uuid("districtId"),
  ALTER COLUMN "createdById" TYPE UUID USING pg_temp.legacy_uuid("createdById");
ALTER TABLE "action_teams"
  ALTER COLUMN "actionId" TYPE UUID USING pg_temp.legacy_uuid("actionId"),
  ALTER COLUMN "teamId" TYPE UUID USING pg_temp.legacy_uuid("teamId");
ALTER TABLE "signups"
  ALTER COLUMN "id" TYPE UUID USING pg_temp.legacy_uuid("id"),
  ALTER COLUMN "actionId" TYPE UUID USING pg_temp.legacy_uuid("actionId");
ALTER TABLE "email_logs"
  ALTER COLUMN "id" TYPE UUID USING pg_temp.legacy_uuid("id"),
  ALTER COLUMN "actionId" TYPE UUID USING pg_temp.legacy_uuid("actionId");
ALTER TABLE "action_statistics"
  ALTER COLUMN "id" TYPE UUID USING pg_temp.legacy_uuid("id"),
  ALTER COLUMN "actionId" TYPE UUID USING pg_temp.legacy_uuid("actionId"),
  ALTER COLUMN "districtId" TYPE UUID USING pg_temp.legacy_uuid("districtId");
ALTER TABLE "action_statistic_teams"
  ALTER COLUMN "statisticId" TYPE UUID USING pg_temp.legacy_uuid("statisticId"),
  ALTER COLUMN "teamId" TYPE UUID USING pg_temp.legacy_uuid("teamId");
ALTER TABLE "login_tokens"
  ALTER COLUMN "id" TYPE UUID USING pg_temp.legacy_uuid("id");
ALTER TABLE "password_tokens"
  ALTER COLUMN "id" TYPE UUID USING pg_temp.legacy_uuid("id"),
  ALTER COLUMN "userId" TYPE UUID USING pg_temp.legacy_uuid("userId");
ALTER TABLE "account_tokens"
  ALTER COLUMN "id" TYPE UUID USING pg_temp.legacy_uuid("id");

ALTER TABLE "teams" ADD CONSTRAINT "teams_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "districts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "user_teams" ADD CONSTRAINT "user_teams_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_teams" ADD CONSTRAINT "user_teams_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "actions" ADD CONSTRAINT "actions_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "actions" ADD CONSTRAINT "actions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "action_teams" ADD CONSTRAINT "action_teams_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "actions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "action_teams" ADD CONSTRAINT "action_teams_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "signups" ADD CONSTRAINT "signups_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "actions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "actions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "action_statistics" ADD CONSTRAINT "action_statistics_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "actions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "action_statistics" ADD CONSTRAINT "action_statistics_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "action_statistic_teams" ADD CONSTRAINT "action_statistic_teams_statisticId_fkey" FOREIGN KEY ("statisticId") REFERENCES "action_statistics"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "action_statistic_teams" ADD CONSTRAINT "action_statistic_teams_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "password_tokens" ADD CONSTRAINT "password_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
