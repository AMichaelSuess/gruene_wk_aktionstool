-- The texts of the campaign header belong to the theme, and all chapters send their emails
-- through the mail server and from the address of the platform.
-- data loss reviewed: no chapter had campaign texts of its own, and the columns for the sender have never been in production
BEGIN;

ALTER TABLE "chapters" DROP CONSTRAINT "chapters_smtp_profile_check";
ALTER TABLE "chapters"
  DROP COLUMN "heroTitleDe",
  DROP COLUMN "heroTitleEn",
  DROP COLUMN "heroTextDe",
  DROP COLUMN "heroTextEn",
  DROP COLUMN "senderAddress",
  DROP COLUMN "smtpProfile";

COMMIT;
