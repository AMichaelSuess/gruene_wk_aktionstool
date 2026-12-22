import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logServerError } from "@/lib/audit";

// Health check for Coolify: the app is running and the database is reachable.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    // Only type, code and first line, not the whole error object
    logServerError("GET /api/health", error);
    return NextResponse.json({ status: "error" }, { status: 503 });
  }
}
