import { auth } from "@/lib/auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { logServerError } from "@/lib/audit";
import { getChapterSettings } from "@/lib/chapter-settings";
import { contentSecurityPolicy, isEmbedPath } from "@/lib/csp";
import { FALLBACK_LOCALE, localePath, splitPath } from "@/i18n/locales";
import { appOrigin, isCrossOriginWrite } from "@/lib/same-origin";
import { apiError } from "@/lib/api-response";
import { platformConfig } from "@/lib/platform-config";
import { pageRedirect } from "@/lib/roles";

const pageGuard = auth((req) => {
  // The internal area requires a session; which pages depends on the role
  const { locale, path } = splitPath(req.nextUrl.pathname);
  const target = req.auth ? pageRedirect(req.auth.user, path) : "/login";
  if (target) {
    return NextResponse.redirect(new URL(localePath(locale ?? FALLBACK_LOCALE, target), req.url));
  }

  return NextResponse.next();
});

// Files in public/: they have no language
const PUBLIC_FILE = /^\/((fonts|leaflet|themes)\/.+|[^/]+\.(ico|png|svg))$/;

/**
 * To the same page with a language in front, query string included. The browser
 * keeps the part after "#" by itself. The target is always a path on our own
 * site: nothing from the request is read as an address.
 */
function redirectToLocale(req: NextRequest): Response {
  const { pathname, search, origin } = req.nextUrl;
  const response = NextResponse.redirect(origin + localePath(FALLBACK_LOCALE, pathname + search), 307);
  // The next visit may get another language
  response.headers.set("Cache-Control", "no-store");
  return response;
}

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
  if (PUBLIC_FILE.test(pathname)) return NextResponse.next();
  const { locale, path } = splitPath(pathname);
  // So everything below, and every page, has a language we know
  if (!locale) return redirectToLocale(req);
  if (path === "/manage" || path.startsWith("/manage/")) {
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
