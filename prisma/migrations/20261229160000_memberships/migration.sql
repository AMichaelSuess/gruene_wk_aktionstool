-- Role and status belong to the membership of a person in a chapter, everything else to
-- the account. Every account so far becomes a member of the first chapter.
--
-- data loss reviewed: "role" and "active" move to "memberships" before the columns are
-- dropped. Deleted people who remain only as the creator of actions become no members;
-- they are in no team and have no links, the DELETE only makes sure of it.
BEGIN;

CREATE TABLE "memberships" (
  "chapterId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "role" "Role" NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "invitedFirstName" TEXT,
  "invitedLastName" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "memberships_pkey" PRIMARY KEY ("chapterId", "userId")
);
CREATE INDEX "memberships_userId_idx" ON "memberships"("userId");
ALTER TABLE "memberships"
  ADD CONSTRAINT "memberships_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "memberships_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "memberships" ("chapterId", "userId", "role", "active", "createdAt")
SELECT '0197a000-0000-7000-8000-000000000001', "id", "role", "active", "createdAt"
FROM "users"
WHERE "email" NOT LIKE '%@geloescht.invalid';

DELETE FROM "user_teams" t WHERE NOT EXISTS (SELECT 1 FROM "memberships" m WHERE m."userId" = t."userId");
DELETE FROM "password_tokens" t WHERE NOT EXISTS (SELECT 1 FROM "memberships" m WHERE m."userId" = t."userId");

ALTER TABLE "users" DROP COLUMN "role", DROP COLUMN "active";

-- A member of a team is a member of its chapter
ALTER TABLE "user_teams" DROP CONSTRAINT "user_teams_userId_fkey";
CREATE INDEX "user_teams_chapterId_userId_idx" ON "user_teams"("chapterId", "userId");
ALTER TABLE "user_teams" ADD CONSTRAINT "user_teams_chapterId_userId_fkey"
  FOREIGN KEY ("chapterId", "userId") REFERENCES "memberships"("chapterId", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- Links from emails work only in the chapter that sent them. The default only fills the
-- existing rows, so links that are on their way keep working
ALTER TABLE "login_tokens" ADD COLUMN "chapterId" UUID NOT NULL DEFAULT '0197a000-0000-7000-8000-000000000001';
ALTER TABLE "login_tokens" ALTER COLUMN "chapterId" DROP DEFAULT;
ALTER TABLE "login_tokens" ADD CONSTRAINT "login_tokens_chapterId_fkey"
  FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "account_tokens" ADD COLUMN "chapterId" UUID NOT NULL DEFAULT '0197a000-0000-7000-8000-000000000001';
ALTER TABLE "account_tokens" ALTER COLUMN "chapterId" DROP DEFAULT;
ALTER TABLE "account_tokens" ADD CONSTRAINT "account_tokens_chapterId_fkey"
  FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "password_tokens" ADD COLUMN "chapterId" UUID NOT NULL DEFAULT '0197a000-0000-7000-8000-000000000001';
ALTER TABLE "password_tokens" ALTER COLUMN "chapterId" DROP DEFAULT;
ALTER TABLE "password_tokens" DROP CONSTRAINT "password_tokens_userId_fkey";
DROP INDEX "password_tokens_userId_idx";
CREATE INDEX "password_tokens_chapterId_userId_idx" ON "password_tokens"("chapterId", "userId");
ALTER TABLE "password_tokens" ADD CONSTRAINT "password_tokens_chapterId_userId_fkey"
  FOREIGN KEY ("chapterId", "userId") REFERENCES "memberships"("chapterId", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
