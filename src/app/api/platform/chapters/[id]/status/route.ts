import type { NextRequest } from "next/server";
import { currentChapterId } from "@/lib/chapter-db";
import { changeStatus } from "@/lib/platform-chapters";
import { platformRoute } from "@/lib/platform-route";

/** PUT: takes a chapter live, archives it or opens it again */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return platformRoute("PUT /api/platform/chapters/[id]/status", async (session) =>
    changeStatus((await params).id, await req.json(), { adminId: session.user.id, currentId: await currentChapterId() })
  );
}
