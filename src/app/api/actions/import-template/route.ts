import { NextResponse } from "next/server";
import { createTemplateExcel } from "@/lib/excel";
import { requireStaff } from "@/lib/require-role";

export async function GET() {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;

  const buffer = await createTemplateExcel();
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="aktionen-vorlage.xlsx"',
    },
  });
}
