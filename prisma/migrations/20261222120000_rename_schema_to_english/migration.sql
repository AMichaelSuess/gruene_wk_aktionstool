-- Renames the German tables, columns, enum types and enum values to the
-- English names schema.prisma uses. Only renames: every table keeps its
-- oid, every row its values, every enum value its position, so
-- prisma/fingerprint.sql gives the same result before and after.
--
-- Column defaults and stored values reference enum values by oid, so they
-- follow RENAME VALUE (e.g. the default of "status" becomes 'ACTIVE').
-- Renaming a primary key constraint renames its index too; unique indexes
-- and plain indexes are renamed with ALTER INDEX.

BEGIN;

-- Enums
ALTER TYPE "AktionStatus" RENAME TO "ActionStatus";
ALTER TYPE "ActionStatus" RENAME VALUE 'AKTIV' TO 'ACTIVE';
ALTER TYPE "ActionStatus" RENAME VALUE 'ABGESAGT' TO 'CANCELLED';
ALTER TYPE "ActionStatus" RENAME VALUE 'GEAENDERT' TO 'CHANGED';

ALTER TYPE "AktionKategorie" RENAME TO "ActionCategory";
ALTER TYPE "ActionCategory" RENAME VALUE 'HAUSTUER' TO 'CANVASSING';
ALTER TYPE "ActionCategory" RENAME VALUE 'FLYERN' TO 'FLYERING';
ALTER TYPE "ActionCategory" RENAME VALUE 'INFOSTAND' TO 'INFO_STAND';
ALTER TYPE "ActionCategory" RENAME VALUE 'PLAKATIEREN' TO 'POSTERING';
ALTER TYPE "ActionCategory" RENAME VALUE 'DISKUSSION' TO 'DISCUSSION';
ALTER TYPE "ActionCategory" RENAME VALUE 'SONSTIGES' TO 'OTHER';

ALTER TYPE "EmailTyp" RENAME TO "EmailType";
ALTER TYPE "EmailType" RENAME VALUE 'BESTAETIGUNG' TO 'CONFIRMATION';
ALTER TYPE "EmailType" RENAME VALUE 'AENDERUNG' TO 'CHANGE';
ALTER TYPE "EmailType" RENAME VALUE 'ABSAGE' TO 'CANCELLATION';
ALTER TYPE "EmailType" RENAME VALUE 'TAEGLICHE_UEBERSICHT' TO 'DAILY_SUMMARY';
ALTER TYPE "EmailType" RENAME VALUE 'ABMELDUNG' TO 'UNSUBSCRIBE';
ALTER TYPE "EmailType" RENAME VALUE 'ERINNERUNG' TO 'REMINDER';

-- wahlkreise -> districts
ALTER TABLE "wahlkreise" RENAME TO "districts";
ALTER TABLE "districts" RENAME COLUMN "nummer" TO "number";
ALTER TABLE "districts" RENAME CONSTRAINT "wahlkreise_pkey" TO "districts_pkey";
ALTER INDEX "wahlkreise_nummer_key" RENAME TO "districts_number_key";

-- teams
ALTER TABLE "teams" RENAME COLUMN "wahlkreisId" TO "districtId";
ALTER TABLE "teams" RENAME CONSTRAINT "teams_wahlkreisId_fkey" TO "teams_districtId_fkey";

-- aktionen -> actions
ALTER TABLE "aktionen" RENAME TO "actions";
ALTER TABLE "actions" RENAME COLUMN "titel" TO "title";
ALTER TABLE "actions" RENAME COLUMN "beschreibung" TO "description";
ALTER TABLE "actions" RENAME COLUMN "datum" TO "date";
ALTER TABLE "actions" RENAME COLUMN "startzeit" TO "startTime";
ALTER TABLE "actions" RENAME COLUMN "endzeit" TO "endTime";
ALTER TABLE "actions" RENAME COLUMN "adresse" TO "address";
ALTER TABLE "actions" RENAME COLUMN "wahlkreisId" TO "districtId";
ALTER TABLE "actions" RENAME COLUMN "ansprechpersonName" TO "contactName";
ALTER TABLE "actions" RENAME COLUMN "ansprechpersonEmail" TO "contactEmail";
ALTER TABLE "actions" RENAME COLUMN "ansprechpersonTelefon" TO "contactPhone";
ALTER TABLE "actions" RENAME COLUMN "maxTeilnehmer" TO "maxParticipants";
ALTER TABLE "actions" RENAME COLUMN "kategorie" TO "category";
ALTER TABLE "actions" RENAME CONSTRAINT "aktionen_pkey" TO "actions_pkey";
ALTER TABLE "actions" RENAME CONSTRAINT "aktionen_createdById_fkey" TO "actions_createdById_fkey";
ALTER TABLE "actions" RENAME CONSTRAINT "aktionen_wahlkreisId_fkey" TO "actions_districtId_fkey";

-- aktion_teams -> action_teams
ALTER TABLE "aktion_teams" RENAME TO "action_teams";
ALTER TABLE "action_teams" RENAME COLUMN "aktionId" TO "actionId";
ALTER TABLE "action_teams" RENAME CONSTRAINT "aktion_teams_pkey" TO "action_teams_pkey";
ALTER TABLE "action_teams" RENAME CONSTRAINT "aktion_teams_aktionId_fkey" TO "action_teams_actionId_fkey";
ALTER TABLE "action_teams" RENAME CONSTRAINT "aktion_teams_teamId_fkey" TO "action_teams_teamId_fkey";
ALTER INDEX "aktion_teams_teamId_idx" RENAME TO "action_teams_teamId_idx";

-- anmeldungen -> signups
ALTER TABLE "anmeldungen" RENAME TO "signups";
ALTER TABLE "signups" RENAME COLUMN "aktionId" TO "actionId";
ALTER TABLE "signups" RENAME COLUMN "vorname" TO "firstName";
ALTER TABLE "signups" RENAME COLUMN "nachname" TO "lastName";
ALTER TABLE "signups" RENAME COLUMN "telefon" TO "phone";
ALTER TABLE "signups" RENAME CONSTRAINT "anmeldungen_pkey" TO "signups_pkey";
ALTER TABLE "signups" RENAME CONSTRAINT "anmeldungen_aktionId_fkey" TO "signups_actionId_fkey";
ALTER INDEX "anmeldungen_aktionId_email_key" RENAME TO "signups_actionId_email_key";
ALTER INDEX "anmeldungen_cancelToken_key" RENAME TO "signups_cancelToken_key";

-- email_logs
ALTER TABLE "email_logs" RENAME COLUMN "typ" TO "type";
ALTER TABLE "email_logs" RENAME COLUMN "empfaengerEmail" TO "recipientEmail";
ALTER TABLE "email_logs" RENAME COLUMN "aktionId" TO "actionId";
ALTER TABLE "email_logs" RENAME COLUMN "gesendetAm" TO "sentAt";
ALTER TABLE "email_logs" RENAME CONSTRAINT "email_logs_aktionId_fkey" TO "email_logs_actionId_fkey";

-- aktion_statistiken -> action_statistics
ALTER TABLE "aktion_statistiken" RENAME TO "action_statistics";
ALTER TABLE "action_statistics" RENAME COLUMN "aktionId" TO "actionId";
ALTER TABLE "action_statistics" RENAME COLUMN "anmeldungenCount" TO "signupCount";
ALTER TABLE "action_statistics" RENAME COLUMN "aktionDatum" TO "actionDate";
ALTER TABLE "action_statistics" RENAME COLUMN "wahlkreisId" TO "districtId";
ALTER TABLE "action_statistics" RENAME COLUMN "geloeschtAm" TO "archivedAt";
ALTER TABLE "action_statistics" RENAME CONSTRAINT "aktion_statistiken_pkey" TO "action_statistics_pkey";
ALTER TABLE "action_statistics" RENAME CONSTRAINT "aktion_statistiken_aktionId_fkey" TO "action_statistics_actionId_fkey";
ALTER TABLE "action_statistics" RENAME CONSTRAINT "aktion_statistiken_wahlkreisId_fkey" TO "action_statistics_districtId_fkey";
ALTER INDEX "aktion_statistiken_aktionId_key" RENAME TO "action_statistics_actionId_key";

-- aktion_statistik_teams -> action_statistic_teams
ALTER TABLE "aktion_statistik_teams" RENAME TO "action_statistic_teams";
ALTER TABLE "action_statistic_teams" RENAME COLUMN "statistikId" TO "statisticId";
ALTER TABLE "action_statistic_teams" RENAME CONSTRAINT "aktion_statistik_teams_pkey" TO "action_statistic_teams_pkey";
ALTER TABLE "action_statistic_teams" RENAME CONSTRAINT "aktion_statistik_teams_statistikId_fkey" TO "action_statistic_teams_statisticId_fkey";
ALTER TABLE "action_statistic_teams" RENAME CONSTRAINT "aktion_statistik_teams_teamId_fkey" TO "action_statistic_teams_teamId_fkey";
ALTER INDEX "aktion_statistik_teams_teamId_idx" RENAME TO "action_statistic_teams_teamId_idx";

COMMIT;
