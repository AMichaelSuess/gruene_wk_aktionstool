import { after, NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { ZodError } from "zod";
import { audit, logServerError } from "@/lib/audit";
import { apiError, validationError } from "@/lib/api-response";
import { sendEmail } from "@/lib/email";
import { passwordChangedEmail } from "@/lib/email-templates";
import { createLoginToken } from "@/lib/login-link";
import { findPasswordToken, redeemPasswordToken } from "@/lib/password-link";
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
    return apiError("rateLimited", 429);
  }

  try {
    const { token, newPassword } = passwordLinkSchema.parse(await readJsonLimited(req, MAX_BODY_BYTES));

    // Checked before hashing, which is slow on purpose
    const user = await findPasswordToken(token);
    if (!user || !(await redeemPasswordToken(token, user, await bcrypt.hash(newPassword, 12)))) {
      failures.recordFailure(ip);
      return apiError("invalidPasswordLink", 404);
    }
    const invitation = user.mustChangePassword;
    audit("PASSWORD_CHANGED", user.id, { ip, method: invitation ? "invitation" : "resetLink" });

    // Not after an invitation: there was no password before
    if (!invitation) {
      after(async () => {
        try {
          await sendEmail({ to: user.email, ...passwordChangedEmail(user.name), type: "ACCOUNT_NOTICE" });
        } catch (error) {
          logServerError("POST /api/password-links/redeem", error);
        }
      });
    }

    return NextResponse.json({ loginToken: await createLoginToken(user.email) });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    if (error instanceof BodyTooLargeError) return apiError("bodyTooLarge", 413);
    if (error instanceof SyntaxError) return apiError("invalidRequest", 400);
    logServerError("POST /api/password-links/redeem", error);
    return apiError("serverError", 500);
  }
}
