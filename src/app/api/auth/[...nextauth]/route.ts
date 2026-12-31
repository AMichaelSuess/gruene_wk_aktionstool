import { NextRequest } from "next/server";
import { handlers } from "@/lib/auth";
import { getChapterSettings } from "@/lib/chapter-settings";

/**
 * Auth.js builds links from the address of the request, for example where to go after
 * logging out. In the container, that is the one the server listens on, "[::]:3000":
 * what src/proxy.ts changes about the address doesn't get here, only its headers do.
 */
const atAddressOfChapter = (handler: (req: NextRequest) => Promise<Response>) => async (req: NextRequest) => {
  const { origin } = await getChapterSettings();
  const { pathname, search } = req.nextUrl;
  return handler(new NextRequest(origin + pathname + search, req));
};

export const GET = atAddressOfChapter(handlers.GET);
export const POST = atAddressOfChapter(handlers.POST);
