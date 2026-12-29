-- A chapter can send its emails from its own address and through its own mail server. The
-- access data stay in the environment (SMTP_PROFILE_<NAME>_…), the table only has the name.
BEGIN;

ALTER TABLE "chapters" ADD COLUMN "senderAddress" TEXT, ADD COLUMN "smtpProfile" TEXT;
-- Without its own address, the mail server would have to send in the name of the platform
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_smtp_profile_check"
  CHECK ("smtpProfile" IS NULL OR ("smtpProfile" ~ '^[A-Z0-9]+$' AND "senderAddress" IS NOT NULL));

COMMIT;
