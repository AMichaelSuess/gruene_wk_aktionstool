import { NextResponse } from "next/server";
import { currentChapterId } from "@/lib/chapter-db";
import { liveChapters } from "@/lib/chapter-settings";
import { findAccount } from "@/lib/members";
import { requireUser } from "@/lib/require-role";

/** GET: the chapters the person can log in to, with their addresses. For the menu, which shows them if there are several */
export async function GET() {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  const current = await currentChapterId();
  const account = await findAccount({ id: session.user.id });
  const mine = new Set(account?.memberships.filter(({ active }) => active).map(({ chapterId }) => chapterId));
  const chapters = (await liveChapters())
    .filter(({ id }) => mine.has(id))
    .map(({ id, shortName, origin }) => ({ name: shortName, url: `${origin}/manage`, current: id === current }));
  return NextResponse.json(chapters);
}
