import type { NextRequest } from "next/server";
import { currentChapterId } from "@/lib/chapter-db";
import { createChapter, listChapters } from "@/lib/platform-chapters";
import { platformRoute } from "@/lib/platform-route";

/** GET: every chapter with its status and addresses; nothing about volunteers */
export async function GET() {
  return platformRoute("GET /api/platform/chapters", async () => listChapters(await currentChapterId()));
}

/** POST: a new chapter as a draft */
export async function POST(req: NextRequest) {
  return platformRoute("POST /api/platform/chapters", async (session) => createChapter(await req.json(), session.user.id), 201);
}
