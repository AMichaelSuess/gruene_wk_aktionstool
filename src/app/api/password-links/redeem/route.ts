import { after, NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { ZodError } from "zod";
import { audit, logServerError } from "@/lib/audit";
import { apiError, rateLimited, validationError, validationIssues } from "@/lib/api-response";
import { currentChapterId } from "@/lib/chapter-db";
import { needsConsent } from "@/lib/consent";
import { createLoginToken } from "@/lib/login-link";
import { findPasswordToken, redeemPasswordToken, sendPasswordChangedNotice } from "@/lib/password-link";
import { clientIp, createFailureCounter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { passwordLinkSchema } from "@/lib/validators";

const MAX_BODY_BYTES = 1024;
const failures = createFailureCounter(20, 60 * 1000);

/**
 * POST: sets the password with the link from an invitation or reset. Answers
 * with a login token: the link has just shown access to the mailbox, so the
 * page can log in with it and the new password, without a second email. The
 * login itself goes through the same checks as every other one.
 */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  if (failures.isBlocked(ip)) {
    return rateLimited("POST /api/password-links/redeem");
  }

  try {
    const { token, newPassword, consent } = passwordLinkSchema.parse(await readJsonLimited(req, MAX_BODY_BYTES));

    // Checked before hashing, which is slow on purpose
    const chapterId = await currentChapterId();
    const user = await findPasswordToken(chapterId, token);
    const asked = !!user && needsConsent(user);
    if (asked && !consent) return validationIssues([{ field: "consent", rule: "required" }]);
    const newConsent = asked ? (consent ?? null) : null;
    if (!user || !(await redeemPasswordToken(token, user, await bcrypt.hash(newPassword, 12), newConsent))) {
      failures.recordFailure(ip);
      return apiError("invalidPasswordLink", 404);
    }
    const invitation = user.mustChangePassword;
    audit("PASSWORD_CHANGED", user.id, { chapterId, ip, method: invitation ? "invitation" : "resetLink" });
    if (newConsent) audit("CONSENT_GIVEN", user.id, { chapterId, version: newConsent });

    // Not after an invitation: there was no password before
    if (!invitation) after(() => sendPasswordChangedNotice(user));

    return NextResponse.json({ loginToken: await createLoginToken(chapterId, user.email) });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    if (error instanceof BodyTooLargeError) return apiError("bodyTooLarge", 413);
    if (error instanceof SyntaxError) return apiError("invalidRequest", 400);
    logServerError("POST /api/password-links/redeem", error);
    return apiError("serverError", 500);
  }
}
