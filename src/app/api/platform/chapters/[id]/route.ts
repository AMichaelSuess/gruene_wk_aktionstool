import type { NextRequest } from "next/server";
import { currentChapterId } from "@/lib/chapter-db";
import { readChapter } from "@/lib/platform-chapters";
import { platformRoute } from "@/lib/platform-route";

/** GET: one chapter, with what is missing before it can go live */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return platformRoute("GET /api/platform/chapters/[id]", async () => readChapter((await params).id, await currentChapterId()));
}
