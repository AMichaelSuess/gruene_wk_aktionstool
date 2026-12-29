-- The hostname decides which chapter a request belongs to. The first start adds the one
-- from NEXTAUTH_URL (src/lib/startup.ts), because a migration can't read variables.
BEGIN;

CREATE TABLE "chapter_domains" (
  "hostname" TEXT NOT NULL,
  "chapterId" UUID NOT NULL,
  -- true or null, never false: the unique index then allows any number of others
  "isPrimary" BOOLEAN,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chapter_domains_pkey" PRIMARY KEY ("hostname"),
  CONSTRAINT "chapter_domains_primary_check" CHECK ("isPrimary"),
  CONSTRAINT "chapter_domains_hostname_check" CHECK ("hostname" = lower("hostname") AND "hostname" !~ '[/@[:space:]]')
);
CREATE UNIQUE INDEX "chapter_domains_chapterId_isPrimary_key" ON "chapter_domains"("chapterId", "isPrimary");
ALTER TABLE "chapter_domains" ADD CONSTRAINT "chapter_domains_chapterId_fkey"
  FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
