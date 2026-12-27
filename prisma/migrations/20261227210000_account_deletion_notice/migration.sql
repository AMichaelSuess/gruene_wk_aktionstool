-- Alone in its migration: PostgreSQL can't use a new enum value in the
-- transaction that adds it.
ALTER TYPE "EmailType" ADD VALUE 'ACCOUNT_DELETION_NOTICE';
