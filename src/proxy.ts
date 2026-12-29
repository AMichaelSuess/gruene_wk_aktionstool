import { auth } from "@/lib/auth";
import type { Session } from "next-auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { logServerError } from "@/lib/audit";
import { getChapterSettings } from "@/lib/chapter-settings";
import { contentSecurityPolicy, isEmbedPath } from "@/lib/csp";
import { FALLBACK_LOCALE, isLocale, localePath, splitPath, type Locale } from "@/i18n/locales";
import { appOrigin, isCrossOriginWrite } from "@/lib/same-origin";
import { apiError } from "@/lib/api-response";
import { withCurrentIds } from "@/lib/ids";
import { platformConfig } from "@/lib/platform-config";
import { pageRedirect } from "@/lib/roles";
import { browserLocale, LANGUAGE_COOKIE } from "@/lib/visitor-locale";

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
const PUBLIC_FILE = /^\/((flags|fonts|leaflet|themes)\/.+|[^/]+\.(ico|png|svg))$/;

/**
 * To the same page with a language in front, query string included. The browser
 * keeps the part after "#" by itself. The target is always a path on our own
 * site: nothing from the request is read as an address.
 */
function redirectToLocale(req: NextRequest, locale: Locale): NextResponse {
  const { pathname, search, origin } = req.nextUrl;
  const response = NextResponse.redirect(origin + localePath(locale, pathname + search), 307);
  // The next visit may get another language
  response.headers.set("Cache-Control", "no-store");
  return response;
}

async function defaultLocale(): Promise<Locale> {
  try {
    return (await getChapterSettings()).defaultLocale;
  } catch (error) {
    logServerError("proxy", error);
    return FALLBACK_LOCALE;
  }
}

/** The cookie from an earlier choice, then the browser, then the default of the chapter */
async function visitorLocale(req: NextRequest): Promise<Locale> {
  const chosen = req.cookies.get(LANGUAGE_COOKIE)?.value;
  if (isLocale(chosen)) return chosen;
  return browserLocale(req.headers.get("accept-language")) ?? (await defaultLocale());
}

// While the session can't be checked, `auth` may hold an error instead of a user
const redirectLoggedIn = auth(async (req) =>
  redirectToLocale(req, (req.auth?.user as Session["user"] | undefined)?.locale ?? (await visitorLocale(req)))
);

// "authjs.session-token", with "__Secure-" in front on https and ".0" behind if it is split
const hasSessionCookie = (req: NextRequest) => req.cookies.getAll().some(({ name }) => name.includes("authjs.session-token"));

/** An address without a language: the best one for this visitor */
async function chooseLocale(req: NextRequest, event: NextFetchEvent): Promise<Response> {
  // The website around the form decides its language, not the visitor
  if (isEmbedPath(req.nextUrl.pathname)) return redirectToLocale(req, await defaultLocale());
  // Auth.js sets cookies, which people without an account must not get
  if (hasSessionCookie(req)) return (await redirectLoggedIn(req, event as never)) ?? redirectToLocale(req, await visitorLocale(req));
  return redirectToLocale(req, await visitorLocale(req));
}

async function respond(req: NextRequest, event: NextFetchEvent): Promise<Response> {
  const { pathname } = req.nextUrl;
  // Links with an ID from before the UUIDs: shared, printed as a QR code, embedded, in emails and calendars
  const current = req.method === "GET" || req.method === "HEAD" ? withCurrentIds(req.nextUrl) : null;
  if (current) return NextResponse.redirect(req.nextUrl.origin + current, 308);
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
  if (!locale) return chooseLocale(req, event);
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
