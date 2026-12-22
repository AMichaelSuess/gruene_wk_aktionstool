import { auth } from "@/lib/auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { appOrigin, isCrossOriginWrite } from "@/lib/same-origin";
import { apiError } from "@/lib/api-response";

// Pages of the internal area that only admins may open. All others
// (actions, statistics, user list, account) are open to experts too;
// the data there is limited to their own teams, the APIs check that themselves.
const ADMIN_ONLY_SECTIONS = ["/manage/teams", "/manage/districts"];

function isAdminOnlyPage(pathname: string) {
  return (
    ADMIN_ONLY_SECTIONS.some((s) => pathname === s || pathname.startsWith(`${s}/`)) ||
    // Create and edit users (/manage/users/new, /manage/users/[id])
    pathname.startsWith("/manage/users/")
  );
}

const pageGuard = auth((req) => {
  const { pathname } = req.nextUrl;

  // The internal area requires a session (EXPERT or ADMIN)
  if (!req.auth) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  if (req.auth.user.role !== "ADMIN" && isAdminOnlyPage(pathname)) {
    return NextResponse.redirect(new URL("/manage/actions", req.url));
  }

  return NextResponse.next();
});

export default function proxy(req: NextRequest, event: NextFetchEvent) {
  if (req.nextUrl.pathname.startsWith("/api/")) {
    // Writing requests only from our own site (protection against CSRF from
    // other subdomains of the same domain; the APIs check permissions themselves)
    if (isCrossOriginWrite(req.method, req.headers.get("origin"), appOrigin(req.nextUrl.origin))) {
      return apiError("forbidden", 403);
    }
    return NextResponse.next();
  }
  return pageGuard(req, event as never);
}

export const config = {
  matcher: ["/manage/:path*", "/api/:path*"],
};
