import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { findAccountToken, redeemAccountToken } from "@/lib/account-link";
import { apiError, rateLimited, validationError } from "@/lib/api-response";
import { audit, logServerError } from "@/lib/audit";
import { currentChapterId } from "@/lib/chapter-db";
import { consentFields } from "@/lib/consent";
import { prisma } from "@/lib/db";
import { toLanguage } from "@/lib/language";
import { createLoginToken, findLoginToken } from "@/lib/login-link";
import { clientIp, createFailureCounter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { newAccountSchema } from "@/lib/validators";

const MAX_BODY_BYTES = 2048;
// Per minute and IP, only links that don't work (see /api/login-links/lookup)
const failures = createFailureCounter(20, 60 * 1000);

class LinkUsedError extends Error {}

/**
 * POST: "Konto anlegen". Creates a volunteer account for the address a login
 * link or the confirmation of a signup was sent to, the only place where one
 * comes into being. The link proves that the person owns the mailbox, so nobody
 * can create one for someone else.
 *
 * The page logs in right afterwards, through the same checks as every other
 * login: with the login link, which isn't used up here, or with a new login
 * token from the answer, because the link from a confirmation can't log in. An address that has an account, even an
 * inactive one or one from another chapter (see ./join), never gets a second one: the database allows each only once,
 * also for parallel requests. The answer is then the same as for a link that
 * doesn't work, and the page looks the link up again.
 */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  if (failures.isBlocked(ip)) {
    return rateLimited("POST /api/accounts");
  }

  try {
    const { token, ...person } = newAccountSchema.parse(await readJsonLimited(req, MAX_BODY_BYTES));

    const chapterId = await currentChapterId();
    const loginLink = await findLoginToken(chapterId, token);
    const found = loginLink ?? (await findAccountToken(chapterId, token));
    if (!found) {
      failures.recordFailure(ip);
      return apiError("invalidLoginLink", 404);
    }

    const { user, loginToken } = await prisma.$transaction(async (tx) => {
      if (!loginLink && !(await redeemAccountToken(chapterId, token, tx))) throw new LinkUsedError();
      const user = await tx.user.create({
        data: {
          email: found.email,
          firstName: person.firstName,
          lastName: person.lastName || null,
          phone: person.phone || null,
          signalName: person.signalName || null,
          locale: toLanguage(person.locale),
          memberships: { create: { chapterId, role: "VOLUNTEER" } },
          password: null,
          lastActiveAt: new Date(),
          ...consentFields(person.consent),
        },
        select: { id: true },
      });
      // Links from other confirmations have done their job too
      await tx.accountToken.deleteMany({ where: { email: found.email } });
      return { user, loginToken: loginLink ? token : await createLoginToken(chapterId, found.email, tx) };
    });
    audit("ACCOUNT_CREATED", user.id, { chapterId, ip });
    audit("CONSENT_GIVEN", user.id, { chapterId, version: person.consent });
    return NextResponse.json({ message: "Account created", loginToken }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    if (error instanceof BodyTooLargeError) return apiError("bodyTooLarge", 413);
    if (error instanceof SyntaxError) return apiError("invalidRequest", 400);
    const exists = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
    if (exists || error instanceof LinkUsedError) {
      return apiError("invalidLoginLink", 404);
    }
    logServerError("POST /api/accounts", error);
    return apiError("serverError", 500);
  }
}
