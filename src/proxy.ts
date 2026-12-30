import { auth } from "@/lib/auth";
import type { Session } from "next-auth";
import { NextRequest, NextResponse, type NextFetchEvent } from "next/server";
import { logServerError } from "@/lib/audit";
import type { ChapterInfo } from "@/lib/chapter";
import { chapterOfHost } from "@/lib/chapter-settings";
import { contentSecurityPolicy, isEmbedPath } from "@/lib/csp";
import { FALLBACK_LOCALE, isLocale, localePath, splitPath, type Locale } from "@/i18n/locales";
import { isCrossOriginWrite } from "@/lib/same-origin";
import { apiError } from "@/lib/api-response";
import { normalizeHost } from "@/lib/hosts";
import { withCurrentIds } from "@/lib/ids";
import { platformConfig } from "@/lib/platform-config";
import { pageRedirect } from "@/lib/roles";
import { browserLocale, LANGUAGE_COOKIE } from "@/lib/visitor-locale";
import { log } from "@/lib/log";

const pageGuard = auth((req) => {
  // The internal area requires a session; which pages depends on the role
  const { locale, path } = splitPath(req.nextUrl.pathname);
  const target = req.auth ? pageRedirect(req.auth.user, path) : "/login";
  if (target) {
    return NextResponse.redirect(new URL(localePath(locale ?? FALLBACK_LOCALE, target), req.nextUrl.origin));
  }

  return NextResponse.next({ request: { headers: req.headers } });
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

/** The cookie from an earlier choice, then the browser, then the default of the chapter */
function visitorLocale(req: NextRequest, { defaultLocale }: ChapterInfo): Locale {
  const chosen = req.cookies.get(LANGUAGE_COOKIE)?.value;
  if (isLocale(chosen)) return chosen;
  return browserLocale(req.headers.get("accept-language")) ?? defaultLocale;
}

// "authjs.session-token", with "__Secure-" in front on https and ".0" behind if it is split
const hasSessionCookie = (req: NextRequest) => req.cookies.getAll().some(({ name }) => name.includes("authjs.session-token"));

/** An address without a language: the best one for this visitor */
async function chooseLocale(req: NextRequest, event: NextFetchEvent, chapter: ChapterInfo): Promise<Response> {
  // The website around the form decides its language, not the visitor
  if (isEmbedPath(req.nextUrl.pathname)) return redirectToLocale(req, chapter.defaultLocale);
  const locale = visitorLocale(req, chapter);
  // Auth.js sets cookies, which people without an account must not get
  if (!hasSessionCookie(req)) return redirectToLocale(req, locale);
  // While the session can't be checked, `auth` may hold an error instead of a user
  const redirectLoggedIn = auth((r) => redirectToLocale(r, (r.auth?.user as Session["user"] | undefined)?.locale ?? locale));
  return (await redirectLoggedIn(req, event as never)) ?? redirectToLocale(req, locale);
}

async function respond(req: NextRequest, event: NextFetchEvent, chapter: ChapterInfo): Promise<Response> {
  const { pathname } = req.nextUrl;
  // The handlers get the headers as they are here
  const goOn = () => NextResponse.next({ request: { headers: req.headers } });
  // Links with an ID from before the UUIDs: shared, printed as a QR code, embedded, in emails and calendars
  const current = req.method === "GET" || req.method === "HEAD" ? withCurrentIds(req.nextUrl) : null;
  if (current) return NextResponse.redirect(chapter.origin + current, 308);
  if (pathname.startsWith("/api/")) {
    // Writing requests only from our own site (protection against CSRF from
    // other subdomains of the same domain; the APIs check permissions themselves)
    if (isCrossOriginWrite(req.method, req.headers.get("origin"), chapter.origin)) {
      // Somebody else's page, or the address of the chapter is wrong: then nothing can be saved any more
      log.warn("CROSS_ORIGIN_REFUSED", { chapterId: chapter.id, route: `${req.method} ${pathname}` }, { perMinute: 1 });
      return apiError("forbidden", 403);
    }
    return goOn();
  }
  if (PUBLIC_FILE.test(pathname)) return goOn();
  // Pages are only read. Scanners send made-up Server Actions, which this app doesn't have
  // and Next.js would log as errors
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) return new NextResponse("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  const { locale, path } = splitPath(pathname);
  // So everything below, and every page, has a language we know
  if (!locale) return chooseLocale(req, event, chapter);
  if (path === "/manage" || path.startsWith("/manage/")) {
    return (await pageGuard(req, event as never)) ?? goOn();
  }
  return goOn();
}

// What an archived chapter still answers: links in emails that were sent before, and its legal pages
const PAGES_OF_ARCHIVED = ["/closed", "/unsubscribe", "/privacy", "/imprint", "/login/keep-account"];
const APIS_OF_ARCHIVED = ["/api/signups/lookup", "/api/signups/unsubscribe", "/api/accounts/keep"];

/** The answer of an archived chapter to everything else; null if the request may go on */
function closed(req: NextRequest, chapter: ChapterInfo): Response | null {
  const { pathname } = req.nextUrl;
  // Every page asks for it. Nobody is logged in here any more, whatever the cookie says
  if (pathname === "/api/auth/session") return NextResponse.json(null);
  if (pathname.startsWith("/api/")) return APIS_OF_ARCHIVED.includes(pathname) ? null : apiError("chapterClosed", 410);
  const { locale, path } = splitPath(pathname);
  if (PUBLIC_FILE.test(pathname) || PAGES_OF_ARCHIVED.includes(path)) return null;
  // Not permanent: the chapter may open again
  const response = NextResponse.redirect(chapter.origin + localePath(locale ?? visitorLocale(req, chapter), "/closed"), 307);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/** Called on this machine by the health check and the scheduled tasks: they belong to no chapter and have no address of one */
const isWithoutChapter = (pathname: string) => pathname === "/api/health" || pathname.startsWith("/api/cron/");

/**
 * The same request at the address of the chapter. Behind the reverse proxy, Next.js takes
 * its own address for that of the request, and Auth.js prefers a header that any visitor
 * can send: from here on, both have the host that was checked.
 */
function atAddressOf(req: NextRequest, { hostname, origin }: ChapterInfo): NextRequest {
  const headers = new Headers(req.headers);
  headers.set("x-forwarded-host", hostname);
  headers.set("x-forwarded-proto", new URL(origin).protocol.slice(0, -1));
  const { pathname, search } = req.nextUrl;
  return new NextRequest(origin + pathname + search, { method: req.method, headers });
}

async function answer(req: NextRequest, event: NextFetchEvent): Promise<{ response: Response; chapter: ChapterInfo | null }> {
  // Next.js fetches a logo that it resizes from itself, without a host. These files are the same in every chapter
  const isInternalImage = !req.headers.has("host") && PUBLIC_FILE.test(req.nextUrl.pathname);
  if (isInternalImage || isWithoutChapter(req.nextUrl.pathname)) return { response: NextResponse.next(), chapter: null };
  let chapter: ChapterInfo | null;
  try {
    chapter = await chapterOfHost(req.headers.get("host"));
  } catch (error) {
    logServerError("proxy", error);
    return { response: new NextResponse("Service unavailable", { status: 503 }), chapter: null };
  }
  // An address nobody has registered shows nothing of any chapter
  if (!chapter) return { response: new NextResponse("Not found", { status: 404 }), chapter: null };
  const { pathname, search } = req.nextUrl;
  if (normalizeHost(req.headers.get("host")) !== chapter.hostname && ["GET", "HEAD"].includes(req.method)) {
    // Another domain of the chapter, e.g. a former one that is still in old emails
    return { response: NextResponse.redirect(chapter.origin + pathname + search, 308), chapter };
  }
  const refused = chapter.archived ? closed(req, chapter) : null;
  return { response: refused ?? (await respond(atAddressOf(req, chapter), event, chapter)), chapter };
}

export default async function proxy(req: NextRequest, event: NextFetchEvent): Promise<Response> {
  const { response, chapter } = await answer(req, event);
  response.headers.set(
    "Content-Security-Policy",
    contentSecurityPolicy({
      mapTileUrl: platformConfig().mapTileUrl,
      // Who may show this page in a frame: nobody, or for the sign-up form the domains in the settings
      embedDomains: isEmbedPath(req.nextUrl.pathname) ? (chapter?.embedDomains ?? []) : null,
    })
  );
  return response;
}

export const config = {
  // Everything but the built files: every page needs the Content Security Policy
  matcher: ["/((?!_next/).*)"],
};
