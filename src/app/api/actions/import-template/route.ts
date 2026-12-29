import { NextRequest, NextResponse } from "next/server";
import { getChapterSettings } from "@/lib/chapter-settings";
import { downloadLocale } from "@/lib/download-locale";
import { translator } from "@/i18n/messages";
import { currentDb } from "@/lib/chapter-db";
import { createTemplateExcel } from "@/lib/excel";
import { requireStaff } from "@/lib/require-role";

export async function GET(req: NextRequest) {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  const districts = await db.district.findMany({ select: { name: true }, orderBy: { number: "asc" } });
  const locale = downloadLocale(req.url);
  const buffer = await createTemplateExcel(locale, await getChapterSettings(), districts);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${translator(locale)("excel.files.template")}.xlsx"`,
    },
  });
}
