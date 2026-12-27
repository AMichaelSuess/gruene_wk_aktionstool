-- Volunteers have no password; consent and last login are recorded for every account.
-- Keeps all data. Older code can't read accounts without a password or with the
-- new role: see "Release with volunteer accounts" in docs/deployment/coolify-deployment.md.
-- AlterTable
ALTER TABLE "users" ADD COLUMN     "consentAt" TIMESTAMPTZ(3),
ADD COLUMN     "consentVersion" TEXT,
ADD COLUMN     "lastActiveAt" TIMESTAMPTZ(3),
ALTER COLUMN "password" DROP NOT NULL;
