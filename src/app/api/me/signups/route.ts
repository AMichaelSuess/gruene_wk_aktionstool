import { NextResponse } from "next/server";
import { apiError } from "@/lib/api-response";
import { logServerError } from "@/lib/audit";
import { currentDb } from "@/lib/chapter-db";
import { ownEmail, signupsOf } from "@/lib/my-signups";
import { requireUser } from "@/lib/require-role";

// GET: own signups with the action and its contact, "Meine Anmeldungen"
export async function GET() {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  try {
    const db = await currentDb();
    const email = await ownEmail(db, session.user.id);
    if (!email) return apiError("unauthorized", 401);
    return NextResponse.json(await signupsOf(db, email));
  } catch (error) {
    logServerError("GET /api/me/signups", error);
    return apiError("serverError", 500);
  }
}
