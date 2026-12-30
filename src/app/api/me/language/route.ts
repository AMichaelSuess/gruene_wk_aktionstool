import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { apiError, validationError } from "@/lib/api-response";
import { audit, logServerError } from "@/lib/audit";
import { getChapterSettings } from "@/lib/chapter-settings";
import { prisma } from "@/lib/db";
import { toLanguage } from "@/lib/language";
import { requireUser } from "@/lib/require-role";
import { languageSchema } from "@/lib/validators";
import { LANGUAGE_COOKIE, languageCookieOptions } from "@/lib/visitor-locale";

/**
 * PUT: the language chosen on the account page, the only place that changes
 * it. Saved in the account for emails and other devices, and in a cookie for
 * the time without a login.
 */
export async function PUT(req: NextRequest) {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  try {
    const { locale } = languageSchema.parse(await req.json());
    await prisma.user.update({ where: { id: session.user.id }, data: { locale: toLanguage(locale) } });
    audit("USER_UPDATED", session.user.id, { chapterId: null, userId: session.user.id, fields: ["locale"] });
    const response = NextResponse.json({ locale });
    response.cookies.set(LANGUAGE_COOKIE, locale, languageCookieOptions((await getChapterSettings()).origin));
    return response;
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    if (error instanceof SyntaxError) return apiError("invalidRequest", 400);
    logServerError("PUT /api/me/language", error);
    return apiError("serverError", 500);
  }
}
