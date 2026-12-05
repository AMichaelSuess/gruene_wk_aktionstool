-- Aktionen ohne Wahlkreis gelten für alle Wahlkreise
ALTER TABLE "aktionen" ALTER COLUMN "wahlkreisId" DROP NOT NULL;
ALTER TABLE "aktion_statistiken" ALTER COLUMN "wahlkreisId" DROP NOT NULL;
