-- Every row belongs to a chapter. All data there is so far belongs to the first one.
--
-- Foreign keys inside a chapter include "chapterId": the database refuses a reference to
-- a row of another chapter, whatever the code does.
BEGIN;

-- A new chapter is a draft without settings. The ones there are already are live
CREATE TYPE "ChapterStatus" AS ENUM ('DRAFT', 'LIVE', 'ARCHIVED');
ALTER TABLE "chapters" ADD COLUMN "status" "ChapterStatus" NOT NULL DEFAULT 'DRAFT';
UPDATE "chapters" SET "status" = 'LIVE';

ALTER TABLE "chapters"
  ALTER COLUMN "shortName" DROP NOT NULL,
  ALTER COLUMN "fullName" DROP NOT NULL,
  ALTER COLUMN "legalName" DROP NOT NULL,
  ALTER COLUMN "responsibleBody" DROP NOT NULL,
  ALTER COLUMN "subtitle" DROP NOT NULL,
  ALTER COLUMN "senderName" DROP NOT NULL,
  ALTER COLUMN "contactEmail" DROP NOT NULL,
  ALTER COLUMN "websiteUrl" DROP NOT NULL,
  ALTER COLUMN "imprintUrl" DROP NOT NULL,
  ALTER COLUMN "addressStreet" DROP NOT NULL,
  ALTER COLUMN "addressPostalCode" DROP NOT NULL,
  ALTER COLUMN "addressCity" DROP NOT NULL,
  ALTER COLUMN "geocodingCity" DROP NOT NULL,
  ALTER COLUMN "mapLatitude" DROP NOT NULL,
  ALTER COLUMN "mapLongitude" DROP NOT NULL,
  ALTER COLUMN "mapZoom" DROP NOT NULL,
  ALTER COLUMN "supervisoryAuthorityName" DROP NOT NULL,
  ALTER COLUMN "supervisoryAuthorityStreet" DROP NOT NULL,
  ALTER COLUMN "supervisoryAuthorityPostalCode" DROP NOT NULL,
  ALTER COLUMN "supervisoryAuthorityCity" DROP NOT NULL,
  ALTER COLUMN "supervisoryAuthorityPhone" DROP NOT NULL,
  ALTER COLUMN "supervisoryAuthorityEmail" DROP NOT NULL,
  ALTER COLUMN "supervisoryAuthorityUrl" DROP NOT NULL;

ALTER TABLE "chapters" ADD CONSTRAINT "chapters_complete_check" CHECK (
  "status" = 'DRAFT' OR num_nulls(
    "shortName",
    "fullName",
    "legalName",
    "responsibleBody",
    "subtitle",
    "senderName",
    "contactEmail",
    "websiteUrl",
    "imprintUrl",
    "addressStreet",
    "addressPostalCode",
    "addressCity",
    "geocodingCity",
    "mapLatitude",
    "mapLongitude",
    "mapZoom",
    "supervisoryAuthorityName",
    "supervisoryAuthorityStreet",
    "supervisoryAuthorityPostalCode",
    "supervisoryAuthorityCity",
    "supervisoryAuthorityPhone",
    "supervisoryAuthorityEmail",
    "supervisoryAuthorityUrl"
  ) = 0
);

-- The rows below need a chapter to belong to. If the app has not created the first one
-- yet, this is an empty draft and the next start fills it in from the environment
-- variables (src/lib/chapter-import.ts, FIRST_CHAPTER_ID)
INSERT INTO "chapters" ("id", "embedDomains", "updatedAt")
VALUES ('0197a000-0000-7000-8000-000000000001', '{}', now())
ON CONFLICT ("id") DO NOTHING;

-- The default only fills the existing rows; from now on the code names the chapter
ALTER TABLE "teams" ADD COLUMN "chapterId" UUID NOT NULL DEFAULT '0197a000-0000-7000-8000-000000000001';
ALTER TABLE "teams" ALTER COLUMN "chapterId" DROP DEFAULT;
ALTER TABLE "districts" ADD COLUMN "chapterId" UUID NOT NULL DEFAULT '0197a000-0000-7000-8000-000000000001';
ALTER TABLE "districts" ALTER COLUMN "chapterId" DROP DEFAULT;
ALTER TABLE "actions" ADD COLUMN "chapterId" UUID NOT NULL DEFAULT '0197a000-0000-7000-8000-000000000001';
ALTER TABLE "actions" ALTER COLUMN "chapterId" DROP DEFAULT;
ALTER TABLE "signups" ADD COLUMN "chapterId" UUID NOT NULL DEFAULT '0197a000-0000-7000-8000-000000000001';
ALTER TABLE "signups" ALTER COLUMN "chapterId" DROP DEFAULT;
ALTER TABLE "email_logs" ADD COLUMN "chapterId" UUID NOT NULL DEFAULT '0197a000-0000-7000-8000-000000000001';
ALTER TABLE "email_logs" ALTER COLUMN "chapterId" DROP DEFAULT;
ALTER TABLE "action_statistics" ADD COLUMN "chapterId" UUID NOT NULL DEFAULT '0197a000-0000-7000-8000-000000000001';
ALTER TABLE "action_statistics" ALTER COLUMN "chapterId" DROP DEFAULT;
ALTER TABLE "user_teams" ADD COLUMN "chapterId" UUID NOT NULL DEFAULT '0197a000-0000-7000-8000-000000000001';
ALTER TABLE "user_teams" ALTER COLUMN "chapterId" DROP DEFAULT;
ALTER TABLE "action_teams" ADD COLUMN "chapterId" UUID NOT NULL DEFAULT '0197a000-0000-7000-8000-000000000001';
ALTER TABLE "action_teams" ALTER COLUMN "chapterId" DROP DEFAULT;
ALTER TABLE "action_statistic_teams" ADD COLUMN "chapterId" UUID NOT NULL DEFAULT '0197a000-0000-7000-8000-000000000001';
ALTER TABLE "action_statistic_teams" ALTER COLUMN "chapterId" DROP DEFAULT;

DROP INDEX "districts_number_key";
CREATE UNIQUE INDEX "districts_chapterId_number_key" ON "districts"("chapterId", "number");
DROP INDEX "action_statistics_actionId_key";
CREATE UNIQUE INDEX "action_statistics_chapterId_actionId_key" ON "action_statistics"("chapterId", "actionId");

-- Targets of the foreign keys
CREATE UNIQUE INDEX "teams_chapterId_id_key" ON "teams"("chapterId", "id");
CREATE UNIQUE INDEX "districts_chapterId_id_key" ON "districts"("chapterId", "id");
CREATE UNIQUE INDEX "actions_chapterId_id_key" ON "actions"("chapterId", "id");
CREATE UNIQUE INDEX "action_statistics_chapterId_id_key" ON "action_statistics"("chapterId", "id");

ALTER TABLE "teams" ADD CONSTRAINT "teams_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "districts" ADD CONSTRAINT "districts_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "actions" ADD CONSTRAINT "actions_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "action_statistics" ADD CONSTRAINT "action_statistics_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "teams" DROP CONSTRAINT "teams_districtId_fkey";
ALTER TABLE "user_teams" DROP CONSTRAINT "user_teams_teamId_fkey";
ALTER TABLE "actions" DROP CONSTRAINT "actions_districtId_fkey";
ALTER TABLE "action_teams" DROP CONSTRAINT "action_teams_actionId_fkey";
ALTER TABLE "action_teams" DROP CONSTRAINT "action_teams_teamId_fkey";
ALTER TABLE "signups" DROP CONSTRAINT "signups_actionId_fkey";
ALTER TABLE "email_logs" DROP CONSTRAINT "email_logs_actionId_fkey";
ALTER TABLE "action_statistics" DROP CONSTRAINT "action_statistics_actionId_fkey";
ALTER TABLE "action_statistics" DROP CONSTRAINT "action_statistics_districtId_fkey";
ALTER TABLE "action_statistic_teams" DROP CONSTRAINT "action_statistic_teams_statisticId_fkey";
ALTER TABLE "action_statistic_teams" DROP CONSTRAINT "action_statistic_teams_teamId_fkey";

ALTER TABLE "teams" ADD CONSTRAINT "teams_chapterId_districtId_fkey" FOREIGN KEY ("chapterId", "districtId") REFERENCES "districts"("chapterId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "user_teams" ADD CONSTRAINT "user_teams_chapterId_teamId_fkey" FOREIGN KEY ("chapterId", "teamId") REFERENCES "teams"("chapterId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "actions" ADD CONSTRAINT "actions_chapterId_districtId_fkey" FOREIGN KEY ("chapterId", "districtId") REFERENCES "districts"("chapterId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "action_teams" ADD CONSTRAINT "action_teams_chapterId_actionId_fkey" FOREIGN KEY ("chapterId", "actionId") REFERENCES "actions"("chapterId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "action_teams" ADD CONSTRAINT "action_teams_chapterId_teamId_fkey" FOREIGN KEY ("chapterId", "teamId") REFERENCES "teams"("chapterId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "signups" ADD CONSTRAINT "signups_chapterId_actionId_fkey" FOREIGN KEY ("chapterId", "actionId") REFERENCES "actions"("chapterId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Only empties "actionId": without the column list it would also empty "chapterId"
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_chapterId_actionId_fkey" FOREIGN KEY ("chapterId", "actionId") REFERENCES "actions"("chapterId", "id") ON DELETE SET NULL ("actionId") ON UPDATE CASCADE;
ALTER TABLE "action_statistics" ADD CONSTRAINT "action_statistics_chapterId_actionId_fkey" FOREIGN KEY ("chapterId", "actionId") REFERENCES "actions"("chapterId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "action_statistics" ADD CONSTRAINT "action_statistics_chapterId_districtId_fkey" FOREIGN KEY ("chapterId", "districtId") REFERENCES "districts"("chapterId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "action_statistic_teams" ADD CONSTRAINT "action_statistic_teams_chapterId_statisticId_fkey" FOREIGN KEY ("chapterId", "statisticId") REFERENCES "action_statistics"("chapterId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "action_statistic_teams" ADD CONSTRAINT "action_statistic_teams_chapterId_teamId_fkey" FOREIGN KEY ("chapterId", "teamId") REFERENCES "teams"("chapterId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
