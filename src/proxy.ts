import { auth } from "@/lib/auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { appOrigin, isCrossOriginWrite } from "@/lib/same-origin";
import { apiError } from "@/lib/api-response";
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
