import { after, NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/db";
import { audit, emailPseudonym, logServerError } from "@/lib/audit";
import { apiError, validationError } from "@/lib/api-response";
import type { ApiErrorBody } from "@/lib/api-errors";
import { isTrustedFor } from "@/lib/credentials";
import { sendEmail } from "@/lib/email";
import { loginLinkEmail } from "@/lib/email-templates";
import { createLoginLink } from "@/lib/login-link";
import { clientIp, createFailureCounter, createRateLimiter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { isStaff } from "@/lib/roles";
import { loginLinkSchema } from "@/lib/validators";

const MAX_BODY_BYTES = 1024;
const WINDOW = 15 * 60 * 1000; // 15 minutes, as long as a link is valid
// Per IP. Not createRateLimiter: that one rejects every new key once it is
// full, so a flood from many addresses would keep all staff from logging in.
const requests = createFailureCounter(20, WINDOW);
// Per account, counted only for existing ones, so the map stays small. Whoever
// uses it up for someone else locks nobody out: the links are in the owner's
// mailbox and work.
const isEmailLimited = createRateLimiter(3, WINDOW);

/** Sends a login link if the address belongs to an active expert or admin. */
async function sendLoginLink(email: string, ip: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, role: true, active: true },
  });
  if (!user || !user.active || !isStaff(user)) {
    // The page doesn't say so, but whoever helps the person must be able to
    // find out. The log never contains the address itself.
    const reason = !user ? "noAccount" : !user.active ? "inactive" : "role";
    audit("LOGIN_LINK_REFUSED", null, { ip, emailHash: emailPseudonym(email), userId: user?.id, reason });
    if (process.env.NODE_ENV === "development") console.info(`No login link for ${email}: ${reason}`);
    return;
  }
  if (isEmailLimited(user.id)) {
    audit("LOGIN_LINK_LIMITED", null, { userId: user.id, ip });
    return;
  }

  const link = await createLoginLink(user.email);
  // SMTP is usually not set up in development. Depends on NODE_ENV only:
  // a production log must never contain a link, whatever is configured.
  if (process.env.NODE_ENV === "development") console.info(`Login link for ${user.email}: ${link}`);

  const sent = await sendEmail({ to: user.email, ...loginLinkEmail(link), type: "LOGIN_LINK" });
  // sent: false = the mail server refused it, the reason is in the email log
  audit("LOGIN_LINK_SENT", null, { userId: user.id, ip, sent });
}

type PostResponse = NextResponse<{ step: "password" | "checkEmail" } | ApiErrorBody>;

/**
 * POST: first step of the login. Answers "checkEmail" for every address,
 * whether it has an account or not: everything that depends on the account
 * happens after the response, so its timing reveals nothing either. Only a
 * browser trusted for this very address gets "password".
 */
export async function POST(req: NextRequest): Promise<PostResponse> {
  const ip = clientIp(req);
  if (requests.isBlocked(ip)) {
    return apiError("rateLimited", 429);
  }
  requests.recordFailure(ip);

  try {
    const { email } = loginLinkSchema.parse(await readJsonLimited(req, MAX_BODY_BYTES));

    if (await isTrustedFor(email)) {
      return NextResponse.json({ step: "password" });
    }

    after(async () => {
      try {
        await sendLoginLink(email, ip);
      } catch (error) {
        logServerError("POST /api/login-links", error);
      }
    });
    return NextResponse.json({ step: "checkEmail" });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    if (error instanceof BodyTooLargeError) return apiError("bodyTooLarge", 413);
    if (error instanceof SyntaxError) return apiError("invalidRequest", 400);
    logServerError("POST /api/login-links", error);
    return apiError("serverError", 500);
  }
}
