import { NextRequest, NextResponse } from "next/server";
import type { Chapter } from "@prisma/client";
import { ZodError } from "zod";
import { apiError, validationError, validationIssues } from "@/lib/api-response";
import { audit, logServerError } from "@/lib/audit";
import { currentChapterId } from "@/lib/chapter-db";
import { defaultSettings, missingSettings } from "@/lib/chapter-defaults";
import { comparable, readPlatformDefaults } from "@/lib/chapter-import";
import { chapterSettingsSchema, isComplete, type ChapterSettingsData } from "@/lib/chapter-schema";
import { forgetChapterSettings } from "@/lib/chapter-settings";
import { prisma } from "@/lib/db";
import { platformConfig, smtpProfiles } from "@/lib/platform-config";
import { requirePlatformAdmin } from "@/lib/require-role";

/** "2026-10", as chapterSettingsSchema reads it */
const monthOf = (date: Date | null) => date?.toISOString().slice(0, 7) ?? null;

/** The stored settings the way PUT takes them; null = the default applies */
function formSettings(chapter: Chapter) {
  if (!isComplete(chapter)) throw new Error("The chapter has no settings");
  const { id: _id, status: _status, createdAt: _createdAt, updatedAt: _updatedAt, ...settings } = chapter;
  return { ...settings, privacyPolicyDate: monthOf(settings.privacyPolicyDate) };
}

// GET: the settings and what applies while one of them is empty
export async function GET() {
  const session = await requirePlatformAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const settings = await prisma.chapter.findUniqueOrThrow({ where: { id: await currentChapterId() } });
    const defaults = defaultSettings(readPlatformDefaults(process.env).defaults);
    return NextResponse.json({
      settings: formSettings(settings),
      defaults: { ...defaults, privacyPolicyDate: monthOf(defaults.privacyPolicyDate), senderAddress: platformConfig().emailFrom || null },
    });
  } catch (error) {
    logServerError("GET /api/chapter", error);
    return apiError("serverError", 500);
  }
}

/** PUT: replaces all settings; one that is left out becomes empty. Counts from the next request on */
export async function PUT(req: NextRequest) {
  const session = await requirePlatformAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const body: unknown = await req.json();
    const settings = chapterSettingsSchema.parse(body);
    // Without a default for it, an empty setting would keep the server from starting
    const missing = missingSettings(settings, readPlatformDefaults(process.env).defaults);
    if (missing.length > 0) {
      return validationIssues(missing.map((field) => ({ field, rule: "required" as const })));
    }
    // Without the access data, the chapter could not send any email, not even for a login
    if (settings.smtpProfile !== null && !smtpProfiles().includes(settings.smtpProfile)) {
      return validationIssues([{ field: "smtpProfile", rule: "unknownSmtpProfile" }]);
    }

    const where = { id: await currentChapterId() };
    const current = await prisma.chapter.findUniqueOrThrow({ where });
    const updated = await prisma.chapter.update({ where, data: settings });
    forgetChapterSettings();

    // Names of the settings only, never their values
    const fields = (Object.keys(settings) as (keyof ChapterSettingsData)[]).filter(
      (field) => comparable(settings[field]) !== comparable(current[field])
    );
    audit("SETTINGS_CHANGED", session.user.id, { fields });
    return NextResponse.json(formSettings(updated));
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    logServerError("PUT /api/chapter", error);
    return apiError("serverError", 500);
  }
}
