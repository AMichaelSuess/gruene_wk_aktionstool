-- Accounts for volunteers. PostgreSQL can't use a new enum value in the
-- transaction that adds it, so this migration does nothing else.
-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'VOLUNTEER';
