-- Chapters with their settings, until now environment variables. Only adds a table and its types.
-- It stays empty: the app creates the first chapter on its next start (src/lib/chapter-import.ts).
-- CreateEnum
CREATE TYPE "DistrictType" AS ENUM ('ELECTORAL_DISTRICT', 'CITY_DISTRICT');

-- CreateEnum
CREATE TYPE "Theme" AS ENUM ('BRUTALIST', 'EMERALD');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('DE', 'EN');

-- CreateTable
CREATE TABLE "chapters" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "shortName" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "legalName" TEXT NOT NULL,
    "responsibleBody" TEXT NOT NULL,
    "subtitle" TEXT NOT NULL,
    "senderName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "websiteUrl" TEXT NOT NULL,
    "imprintUrl" TEXT NOT NULL,
    "addressStreet" TEXT NOT NULL,
    "addressPostalCode" TEXT NOT NULL,
    "addressCity" TEXT NOT NULL,
    "geocodingCity" TEXT NOT NULL,
    "mapLatitude" DOUBLE PRECISION NOT NULL,
    "mapLongitude" DOUBLE PRECISION NOT NULL,
    "mapZoom" INTEGER NOT NULL,
    "supervisoryAuthorityName" TEXT NOT NULL,
    "supervisoryAuthorityStreet" TEXT NOT NULL,
    "supervisoryAuthorityPostalCode" TEXT NOT NULL,
    "supervisoryAuthorityCity" TEXT NOT NULL,
    "supervisoryAuthorityPhone" TEXT NOT NULL,
    "supervisoryAuthorityEmail" TEXT NOT NULL,
    "supervisoryAuthorityUrl" TEXT NOT NULL,
    "dpoName" TEXT,
    "dpoStreet" TEXT,
    "dpoPostalCode" TEXT,
    "dpoCity" TEXT,
    "dpoEmail" TEXT,
    "dpoPhone" TEXT,
    "dpoContactUrl" TEXT,
    "teamNames" TEXT,
    "theme" "Theme",
    "defaultLanguage" "Language",
    "heroTitleDe" TEXT,
    "heroTitleEn" TEXT,
    "heroTextDe" TEXT,
    "heroTextEn" TEXT,
    "districtType" "DistrictType",
    "showDistrictNumbers" BOOLEAN,
    "privacyPolicyDate" DATE,
    "embedDomains" TEXT[],
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "chapters_pkey" PRIMARY KEY ("id")
);
