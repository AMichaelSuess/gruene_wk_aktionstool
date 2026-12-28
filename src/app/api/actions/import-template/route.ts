import { NextResponse } from "next/server";
import { getChapterSettings } from "@/lib/chapter-settings";
import { prisma } from "@/lib/db";
import { createTemplateExcel } from "@/lib/excel";
import { requireStaff } from "@/lib/require-role";

export async function GET() {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;

  const districts = await prisma.district.findMany({ select: { name: true }, orderBy: { number: "asc" } });
  const buffer = await createTemplateExcel(await getChapterSettings(), districts);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="aktionen-vorlage.xlsx"',
    },
  });
}
