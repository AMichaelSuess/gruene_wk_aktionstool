import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import {
  API_ERRORS,
  isValidationRule,
  issueMessage,
  type ApiErrorBody,
  type ApiErrorCode,
  type ValidationIssue,
} from "@/lib/api-errors";
import { log } from "@/lib/log";

/** Error response with its code and English message, see src/lib/api-errors.ts */
export function apiError(
  code: ApiErrorCode,
  status: number,
  extra: Pick<ApiErrorBody, "limit"> = {}
): NextResponse<ApiErrorBody> {
  return NextResponse.json({ error: API_ERRORS[code], code, ...extra }, { status });
}

/** 429. One line a minute and route says so, without the IP: a flood must not fill the log */
export function rateLimited(route: string): NextResponse<ApiErrorBody> {
  log.warn("RATE_LIMITED", { route }, { perMinute: 1, about: route });
  return apiError("rateLimited", 429);
}

/** 400 with every rejected field; the message is the first one */
export function validationError(error: ZodError): NextResponse<ApiErrorBody> {
  return validationIssues(toIssues(error));
}

export function validationIssues(issues: ValidationIssue[]): NextResponse<ApiErrorBody> {
  const error = issues.length > 0 ? issueMessage(issues[0]) : API_ERRORS.validation;
  return NextResponse.json({ error, code: "validation", issues }, { status: 400 });
}

/**
 * The checks in src/lib/validators.ts carry a validation rule as their
 * message. Zod's own checks without one (an unknown enum value, a wrong type)
 * become "invalid".
 */
export function toIssues(error: ZodError): ValidationIssue[] {
  return error.issues.map((issue) => {
    const result: ValidationIssue = {
      field: issue.path.join("."),
      rule: isValidationRule(issue.message) ? issue.message : "invalid",
    };
    const limit =
      issue.code === "too_small"
        ? issue.minimum
        : issue.code === "too_big"
          ? issue.maximum
          : issue.code === "custom"
            ? (issue.params as { limit?: unknown } | undefined)?.limit
            : undefined;
    if (typeof limit === "number" || typeof limit === "bigint") result.limit = Number(limit);
    return result;
  });
}
