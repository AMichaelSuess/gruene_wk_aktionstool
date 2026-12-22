-- Translates the German values stored in "email_logs"."status" to the
-- English ones the code writes (src/lib/email-log.ts). The column stays free
-- text and the schema does not change. The text after the prefix is kept:
-- error messages come from nodemailer and are English already, except the
-- German fallback for a thrown non-Error, which is translated as well; names
-- are personal data. Only UPDATEs, no row is removed: the row count stays,
-- the checksum of "email_logs" changes.

BEGIN;

UPDATE "email_logs" SET "status" = 'SENT'
  WHERE "status" = 'GESENDET';

UPDATE "email_logs" SET "status" = 'FAILED' || substr("status", length('FEHLER') + 1)
  WHERE "status" LIKE 'FEHLER:%';

UPDATE "email_logs" SET "status" = 'FAILED: Unknown error'
  WHERE "status" = 'FAILED: Unbekannter Fehler';

UPDATE "email_logs" SET "status" = 'UNSUBSCRIBED' || substr("status", length('ABMELDUNG') + 1)
  WHERE "status" LIKE 'ABMELDUNG:%';

COMMIT;
