import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { findAccountToken, redeemAccountToken } from "@/lib/account-link";
import { apiError, validationError } from "@/lib/api-response";
import { audit, logServerError } from "@/lib/audit";
import { consentFields, CONSENT_VERSION } from "@/lib/consent";
import { prisma } from "@/lib/db";
import { createLoginToken, findLoginToken } from "@/lib/login-link";
import { fullNameFields, nameFields } from "@/lib/person-name";
import { clientIp, createFailureCounter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { newAccountDetailsSchema, newAccountSchema } from "@/lib/validators";

const MAX_BODY_BYTES = 2048;
// Per minute and IP, only links that don't work (see /api/login-links/lookup)
const failures = createFailureCounter(20, 60 * 1000);

/** The person as the form sends them: name and contact details, or only the name */
function parseAccount(body: unknown) {
  if (typeof body === "object" && body !== null && "firstName" in body) {
    const { token, phone, signalName, ...names } = newAccountDetailsSchema.parse(body);
    return { token, person: { ...fullNameFields(names), phone: phone || null, signalName: signalName || null } };
  }
  const { token, name } = newAccountSchema.parse(body);
  return { token, person: nameFields(name) };
}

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
 * inactive one, never gets a second one: the database allows each only once,
 * also for parallel requests. The answer is then the same as for a link that
 * doesn't work, and the page looks the link up again.
 */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  if (failures.isBlocked(ip)) {
    return apiError("rateLimited", 429);
  }

  try {
    const { token, person } = parseAccount(await readJsonLimited(req, MAX_BODY_BYTES));

    const loginLink = await findLoginToken(token);
    const found = loginLink ?? (await findAccountToken(token));
    if (!found) {
      failures.recordFailure(ip);
      return apiError("invalidLoginLink", 404);
    }

    const { user, loginToken } = await prisma.$transaction(async (tx) => {
      if (!loginLink && !(await redeemAccountToken(token, tx))) throw new LinkUsedError();
      const user = await tx.user.create({
        data: {
          email: found.email,
          ...person,
          role: "VOLUNTEER",
          password: null,
          lastActiveAt: new Date(),
          ...consentFields(),
        },
        select: { id: true },
      });
      // Links from other confirmations have done their job too
      await tx.accountToken.deleteMany({ where: { email: found.email } });
      return { user, loginToken: loginLink ? token : await createLoginToken(found.email, tx) };
    });
    audit("ACCOUNT_CREATED", user.id, { ip });
    audit("CONSENT_GIVEN", user.id, { version: CONSENT_VERSION });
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
