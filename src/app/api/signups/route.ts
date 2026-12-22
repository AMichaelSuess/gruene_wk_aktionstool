import { NextRequest, NextResponse, after } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/db";
import { hasStarted } from "@/lib/action-time";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { signupSchema } from "@/lib/validators";
import { sendEmail } from "@/lib/email";
import { signupConfirmationEmail } from "@/lib/email-templates";
import { icsFile, icsFileName } from "@/lib/calendar";
import { logServerError } from "@/lib/audit";
import type { ActionStatus } from "@prisma/client";
import { ZodError } from "zod";
import { apiError, validationError } from "@/lib/api-response";
import { API_ERRORS, type ApiErrorBody, type ApiErrorCode } from "@/lib/api-errors";

// Rate limiting per client IP
const isRateLimited = createRateLimiter(10, 60 * 1000); // per minute

const MAX_BODY_BYTES = 32 * 1024;

class ActionFullError extends Error {}

type SignupFailure = Extract<ApiErrorCode, "actionUnavailable" | "actionFull" | "signupFailed">;

type SignupOutcome =
  | { actionId: string; success: true }
  | { actionId: string; error: string; code: SignupFailure };

function failed(actionId: string, code: SignupFailure): SignupOutcome {
  return { actionId, error: API_ERRORS[code], code };
}

// Declared, because TypeScript would drop the answer with results from an
// inferred return type: the bot trap answer has a subset of its fields
type PostResponse = NextResponse<
  { message: string } | { message: string; results: SignupOutcome[] } | ApiErrorBody
>;

interface ActionWithCount {
  id: string;
  title: string;
  description: string | null;
  date: Date;
  startTime: string;
  endTime: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  maxParticipants: number | null;
  status: ActionStatus;
  updatedAt: Date;
  _count: { signups: number };
}

/**
 * One calendar file per action (Outlook imports only the first event of a
 * file with several). The signups are already saved here: a broken calendar
 * file must not cost the confirmation email, so it is left out instead.
 */
function calendarAttachments(actions: ActionWithCount[]) {
  try {
    return actions.map((action) => ({
      filename: icsFileName(action),
      content: icsFile(action, {
        name: action.contactName,
        email: action.contactEmail,
        phone: action.contactPhone,
      }),
      contentType: "text/calendar; charset=utf-8; method=PUBLISH",
    }));
  } catch (error) {
    logServerError("POST /api/signups (calendar file)", error);
    return undefined;
  }
}

export async function POST(req: NextRequest): Promise<PostResponse> {
  // Rate limiting
  if (isRateLimited(clientIp(req))) {
    return apiError("rateLimited", 429);
  }

  try {
    // A real signup is well under 1 KB; reject anything large before parsing
    const body = (await readJsonLimited(req, MAX_BODY_BYTES)) as Record<string, unknown>;

    // Honeypot check
    if (typeof body?.honeypot === "string" && body.honeypot.length > 0) {
      // Silently accept but don't process (bot trap)
      return NextResponse.json({ message: "Signup saved" });
    }

    const validated = signupSchema.parse(body);

    // Create registrations for each action.
    // An existing registration is answered exactly like a new one, so the
    // response does not reveal whether an email address is already
    // registered for an action (DSGVO: participation is political opinion).
    const results: SignupOutcome[] = [];
    const successfulActions: Array<{ action: ActionWithCount; cancelToken: string }> = [];
    const existingActions: Array<{ action: ActionWithCount; cancelToken: string }> = [];

    // Each action only once, even if the request lists it several times
    for (const actionId of new Set(validated.actionIds)) {
      // Check if action exists and is active
      const action = await prisma.action.findUnique({
        where: { id: actionId },
        include: { _count: { select: { signups: true } } },
      });

      // Started or past actions take no new signups (they would escape the
      // 72 h cleanup, which has already run for them)
      if (!action || action.status === "CANCELLED" || hasStarted(action)) {
        results.push(failed(actionId, "actionUnavailable"));
        continue;
      }

      // Check max participants
      if (action.maxParticipants && action._count.signups >= action.maxParticipants) {
        results.push(failed(actionId, "actionFull"));
        continue;
      }

      try {
        const cancelToken = crypto.randomBytes(32).toString("hex");
        const data = {
          actionId: actionId,
          firstName: validated.firstName,
          lastName: validated.lastName,
          email: validated.email,
          phone: validated.phone || null,
          signalName: validated.signalName || null,
          cancelToken,
        };
        const maxParticipants = action.maxParticipants;
        if (maxParticipants) {
          // The check above can pass for several parallel signups at once.
          // A transaction-scoped advisory lock per action serializes them,
          // so the count below sees every earlier signup. Other actions are
          // not blocked.
          await prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${actionId}))`;
            const count = await tx.signup.count({ where: { actionId: actionId } });
            if (count >= maxParticipants) throw new ActionFullError();
            await tx.signup.create({ data });
          });
        } else {
          await prisma.signup.create({ data });
        }
        successfulActions.push({ action, cancelToken });
        results.push({ actionId, success: true });
      } catch (err) {
        if (err instanceof ActionFullError) {
          results.push(failed(actionId, "actionFull"));
          continue;
        }
        // Unique constraint violation
        if (err instanceof Error && err.message.includes("Unique")) {
          const existing = await prisma.signup.findUnique({
            where: { actionId_email: { actionId: actionId, email: validated.email } },
            select: { cancelToken: true },
          });
          if (existing?.cancelToken) {
            existingActions.push({ action, cancelToken: existing.cancelToken });
          }
          results.push({ actionId, success: true });
        } else {
          results.push(failed(actionId, "signupFailed"));
        }
      }
    }

    // Send a confirmation email only if something new was created. It also
    // lists existing registrations, so only the mailbox owner learns about them.
    if (successfulActions.length > 0) {
      const confirmed = [...successfulActions, ...existingActions];
      const emailData = signupConfirmationEmail(
        validated.firstName,
        validated.email,
        confirmed.map((s) => ({
          id: s.action.id,
          title: s.action.title,
          description: s.action.description,
          date: s.action.date,
          startTime: s.action.startTime,
          endTime: s.action.endTime,
          address: s.action.address,
          contactName: s.action.contactName,
          contactEmail: s.action.contactEmail,
          contactPhone: s.action.contactPhone,
        })),
        confirmed.map((s) => s.cancelToken)
      );

      const attachments = calendarAttachments(confirmed.map((s) => s.action));

      // Erst nach der Antwort senden: sonst waere eine Anmeldung, die nur schon
      // bestehende Anmeldungen trifft (keine Mail), messbar schneller und die
      // Antwortzeit verriete, wer schon angemeldet ist. sendEmail faengt alle
      // Fehler selbst ab.
      after(() =>
        sendEmail({
          to: validated.email,
          subject: emailData.subject,
          html: emailData.html,
          type: "CONFIRMATION",
          attachments,
        })
      );
    }

    return NextResponse.json({
      message: `Signed up for ${successfulActions.length + existingActions.length} action(s)`,
      results,
    });
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return apiError("bodyTooLarge", 413);
    }
    if (error instanceof SyntaxError) {
      return apiError("invalidRequest", 400);
    }
    if (error instanceof ZodError) {
      return validationError(error);
    }
    logServerError("POST /api/signups", error);
    return apiError("serverError", 500);
  }
}
