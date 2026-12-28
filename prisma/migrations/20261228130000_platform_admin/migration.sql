-- Who may change the settings of the chapter. Nobody has the flag yet: the
-- first one is appointed with prisma/platform-admin.ts
ALTER TABLE "users" ADD COLUMN "platformAdmin" BOOLEAN NOT NULL DEFAULT false;
