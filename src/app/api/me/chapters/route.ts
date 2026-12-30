import { NextResponse } from "next/server";
import { currentChapterId } from "@/lib/chapter-db";
import { liveChapters } from "@/lib/chapter-settings";
import { asMember, findAccount } from "@/lib/members";
import { requireUser } from "@/lib/require-role";

/** GET: the chapters the person can log in to, with their addresses. For the page "Meine Kreisverbände", which the menu shows if there are several */
export async function GET() {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  const current = await currentChapterId();
  const account = await findAccount({ id: session.user.id });
  const chapters = (await liveChapters())
    .filter(({ id }) => asMember(account, id)?.active)
    .map(({ id, shortName, origin }) => ({ name: shortName, url: `${origin}/manage`, current: id === current }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  return NextResponse.json(chapters);
}
