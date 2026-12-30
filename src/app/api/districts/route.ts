import { NextResponse } from "next/server";
import { currentDb } from "@/lib/chapter-db";

// Public (filters, forms). Platform admins change them with the settings of the chapter
export async function GET() {
  const db = await currentDb();
  return NextResponse.json(await db.district.findMany({ orderBy: { number: "asc" } }));
}
