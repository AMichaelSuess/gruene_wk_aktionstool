import { auth } from "@/lib/auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { logServerError } from "@/lib/audit";
import { getChapterSettings } from "@/lib/chapter-settings";
import { contentSecurityPolicy, isEmbedPath } from "@/lib/csp";
import { appOrigin, isCrossOriginWrite } from "@/lib/same-origin";
import { apiError } from "@/lib/api-response";
import { platformConfig } from "@/lib/platform-config";
import { pageRedirect } from "@/lib/roles";

const pageGuard = auth((req) => {
  // The internal area requires a session; which pages depends on the role
  if (!req.auth) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  const target = pageRedirect(req.auth.user, req.nextUrl.pathname);
  if (target) {
    return NextResponse.redirect(new URL(target, req.url));
  }

  return NextResponse.next();
});

async function respond(req: NextRequest, event: NextFetchEvent): Promise<Response> {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/")) {
    // Writing requests only from our own site (protection against CSRF from
    // other subdomains of the same domain; the APIs check permissions themselves)
    if (isCrossOriginWrite(req.method, req.headers.get("origin"), appOrigin(req.nextUrl.origin))) {
      return apiError("forbidden", 403);
    }
    return NextResponse.next();
  }
  if (pathname === "/manage" || pathname.startsWith("/manage/")) {
    return (await pageGuard(req, event as never)) ?? NextResponse.next();
  }
  return NextResponse.next();
}

/** Who may show this page in a frame: nobody, or for the sign-up form the domains in the settings */
async function embedDomainsFor(pathname: string): Promise<string[] | null> {
  if (!isEmbedPath(pathname)) return null;
  try {
    return (await getChapterSettings()).embedDomains;
  } catch (error) {
    // Without the settings, only our own site
    logServerError("proxy", error);
    return [];
  }
}

export default async function proxy(req: NextRequest, event: NextFetchEvent): Promise<Response> {
  const response = await respond(req, event);
  response.headers.set(
    "Content-Security-Policy",
    contentSecurityPolicy({
      mapTileUrl: platformConfig().mapTileUrl,
      embedDomains: await embedDomainsFor(req.nextUrl.pathname),
    })
  );
  return response;
}

export const config = {
  // Everything but the built files: every page needs the Content Security Policy
  matcher: ["/((?!_next/).*)"],
};
