import { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { ZodError } from "zod";
import type { ApiErrorBody, ApiErrorCode } from "@/lib/api-errors";
import { apiError, validationError } from "@/lib/api-response";
import { logServerError } from "@/lib/audit";
import { isMissingRow } from "@/lib/prisma-errors";
import { requirePlatformAdmin } from "@/lib/require-role";

/** A reason to refuse that the page explains */
export class Refusal extends Error {
  constructor(readonly code: ApiErrorCode, readonly status: number) {
    super(code);
  }
}

/** The handler of a route for platform admins: checks who is asking, then answers with what `work` returns */
export async function platformRoute<T>(route: string, work: (session: Session) => Promise<T>, status = 200): Promise<NextResponse<T | ApiErrorBody>> {
  const session = await requirePlatformAdmin();
  if (session instanceof NextResponse) return session;
  try {
    return NextResponse.json(await work(session), { status });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    if (error instanceof Refusal) return apiError(error.code, error.status);
    if (isMissingRow(error)) return apiError("chapterNotFound", 404);
    logServerError(route, error);
    return apiError("serverError", 500);
  }
}
