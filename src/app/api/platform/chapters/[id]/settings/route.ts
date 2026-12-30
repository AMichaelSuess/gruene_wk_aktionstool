import type { NextRequest } from "next/server";
import { readSettings, saveSettings } from "@/lib/chapter-form";
import { platformRoute } from "@/lib/platform-route";

type Context = { params: Promise<{ id: string }> };

/** GET: the settings and districts of a chapter, and what applies while a setting is empty */
export async function GET(_req: NextRequest, { params }: Context) {
  return platformRoute("GET /api/platform/chapters/[id]/settings", async () => readSettings((await params).id));
}

/** PUT: replaces all of them. In a draft, required settings may still be missing */
export async function PUT(req: NextRequest, { params }: Context) {
  return platformRoute("PUT /api/platform/chapters/[id]/settings", async (session) => saveSettings((await params).id, await req.json(), session.user.id));
}
