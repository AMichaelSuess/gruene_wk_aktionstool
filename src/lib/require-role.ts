import type { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { auth } from "@/lib/auth";
import type { ApiErrorBody } from "@/lib/api-errors";
import { apiError } from "@/lib/api-response";
import { isAdmin, isStaff } from "@/lib/roles";

/**
 * Login and role checks of the API routes. Routes never call auth() themselves
 * (src/__tests__/security/route-access.test.ts checks that):
 *
 *   const session = await requireStaff();
 *   if (session instanceof NextResponse) return session;
 */
type Guarded = Promise<Session | NextResponse<ApiErrorBody>>;

/** Any logged-in person, whatever their role: only for their own data */
export async function requireUser(): Guarded {
  return (await auth()) ?? apiError("unauthorized", 401);
}

/** Experts and admins. Experts still need the team check (src/lib/action-teams.ts) */
export async function requireStaff(): Guarded {
  const session = await auth();
  if (!session) return apiError("unauthorized", 401);
  return isStaff(session.user) ? session : apiError("forbidden", 403);
}

/** Admins only; 401 for everyone else, logged in or not */
export async function requireAdmin(): Guarded {
  const session = await auth();
  return session && isAdmin(session.user) ? session : apiError("unauthorized", 401);
}

/**
 * For public routes that show staff more: the session of an expert or admin,
 * null for everyone else. Other logged-in people get the public view.
 */
export async function staffSession(): Promise<Session | null> {
  const session = await auth();
  return session && isStaff(session.user) ? session : null;
}
