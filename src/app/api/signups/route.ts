import { NextRequest, NextResponse, after } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/db";
import { hatBegonnen } from "@/lib/aktion-zeit";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { anmeldungSchema } from "@/lib/validators";
import { sendEmail } from "@/lib/email";
import { anmeldebestaetigungEmail } from "@/lib/email-templates";
import { icsDatei, icsDateiname } from "@/lib/kalender";
import { logServerError } from "@/lib/audit";
import type { ActionStatus } from "@prisma/client";

// Rate limiting per client IP
const isRateLimited = createRateLimiter(10, 60 * 1000); // per minute

const MAX_BODY_BYTES = 32 * 1024;

class AktionVollError extends Error {}

type SignupOutcome = { aktionId: string; success: true } | { aktionId: string; error: string };

// Declared, because TypeScript would drop the answer with results from an
// inferred return type: the bot trap answer has a subset of its fields
type PostResponse = NextResponse<
  { message: string } | { message: string; results: SignupOutcome[] } | { error: string; details?: Error }
>;

interface AktionWithCount {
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
function kalenderAnhaenge(aktionen: AktionWithCount[]) {
  try {
    return aktionen.map((aktion) => ({
      filename: icsDateiname(aktion),
      content: icsDatei(aktion, {
        name: aktion.contactName,
        email: aktion.contactEmail,
        telefon: aktion.contactPhone,
      }),
      contentType: "text/calendar; charset=utf-8; method=PUBLISH",
    }));
  } catch (error) {
    logServerError("POST /api/signups (Kalenderdatei)", error);
    return undefined;
  }
}

export async function POST(req: NextRequest): Promise<PostResponse> {
  // Rate limiting
  if (isRateLimited(clientIp(req))) {
    return NextResponse.json(
      { error: "Zu viele Anfragen. Bitte versuche es später erneut." },
      { status: 429 }
    );
  }

  try {
    // A real signup is well under 1 KB; reject anything large before parsing
    const body = (await readJsonLimited(req, MAX_BODY_BYTES)) as Record<string, unknown>;

    // Honeypot check
    if (typeof body?.honeypot === "string" && body.honeypot.length > 0) {
      // Silently accept but don't process (bot trap)
      return NextResponse.json({ message: "Anmeldung erfolgreich" });
    }

    const validated = anmeldungSchema.parse(body);

    // Create registrations for each action.
    // An existing registration is answered exactly like a new one, so the
    // response does not reveal whether an email address is already
    // registered for an action (DSGVO: participation is political opinion).
    const results: SignupOutcome[] = [];
    const successfulAktionen: Array<{ aktion: AktionWithCount; cancelToken: string }> = [];
    const existingAktionen: Array<{ aktion: AktionWithCount; cancelToken: string }> = [];

    // Each action only once, even if the request lists it several times
    for (const aktionId of new Set(validated.aktionIds)) {
      // Check if action exists and is active
      const aktion = await prisma.action.findUnique({
        where: { id: aktionId },
        include: { _count: { select: { signups: true } } },
      });

      // Started or past actions take no new signups (they would escape the
      // 72 h cleanup, which has already run for them)
      if (!aktion || aktion.status === "CANCELLED" || hatBegonnen(aktion)) {
        results.push({ aktionId, error: "Aktion nicht verfügbar" });
        continue;
      }

      // Check max participants
      if (aktion.maxParticipants && aktion._count.signups >= aktion.maxParticipants) {
        results.push({ aktionId, error: "Aktion ist bereits voll" });
        continue;
      }

      try {
        const cancelToken = crypto.randomBytes(32).toString("hex");
        const data = {
          actionId: aktionId,
          firstName: validated.vorname,
          lastName: validated.nachname,
          email: validated.email,
          phone: validated.telefon || null,
          signalName: validated.signalName || null,
          cancelToken,
        };
        const maxTeilnehmer = aktion.maxParticipants;
        if (maxTeilnehmer) {
          // The check above can pass for several parallel signups at once.
          // A transaction-scoped advisory lock per action serializes them,
          // so the count below sees every earlier signup. Other actions are
          // not blocked.
          await prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${aktionId}))`;
            const count = await tx.signup.count({ where: { actionId: aktionId } });
            if (count >= maxTeilnehmer) throw new AktionVollError();
            await tx.signup.create({ data });
          });
        } else {
          await prisma.signup.create({ data });
        }
        successfulAktionen.push({ aktion, cancelToken });
        results.push({ aktionId, success: true });
      } catch (err) {
        if (err instanceof AktionVollError) {
          results.push({ aktionId, error: "Aktion ist bereits voll" });
          continue;
        }
        // Unique constraint violation
        if (err instanceof Error && err.message.includes("Unique")) {
          const existing = await prisma.signup.findUnique({
            where: { actionId_email: { actionId: aktionId, email: validated.email } },
            select: { cancelToken: true },
          });
          if (existing?.cancelToken) {
            existingAktionen.push({ aktion, cancelToken: existing.cancelToken });
          }
          results.push({ aktionId, success: true });
        } else {
          results.push({ aktionId, error: "Fehler bei der Anmeldung" });
        }
      }
    }

    // Send a confirmation email only if something new was created. It also
    // lists existing registrations, so only the mailbox owner learns about them.
    if (successfulAktionen.length > 0) {
      const confirmed = [...successfulAktionen, ...existingAktionen];
      const emailData = anmeldebestaetigungEmail(
        validated.vorname,
        validated.email,
        confirmed.map((s) => ({
          id: s.aktion.id,
          titel: s.aktion.title,
          beschreibung: s.aktion.description,
          datum: s.aktion.date,
          startzeit: s.aktion.startTime,
          endzeit: s.aktion.endTime,
          adresse: s.aktion.address,
          ansprechpersonName: s.aktion.contactName,
          ansprechpersonEmail: s.aktion.contactEmail,
          ansprechpersonTelefon: s.aktion.contactPhone,
        })),
        confirmed.map((s) => s.cancelToken)
      );

      const attachments = kalenderAnhaenge(confirmed.map((s) => s.aktion));

      // Erst nach der Antwort senden: sonst waere eine Anmeldung, die nur schon
      // bestehende Anmeldungen trifft (keine Mail), messbar schneller und die
      // Antwortzeit verriete, wer schon angemeldet ist. sendEmail faengt alle
      // Fehler selbst ab.
      after(() =>
        sendEmail({
          to: validated.email,
          subject: emailData.subject,
          html: emailData.html,
          typ: "CONFIRMATION",
          attachments,
        })
      );
    }

    return NextResponse.json({
      message: `Erfolgreich für ${successfulAktionen.length + existingAktionen.length} Aktion(en) angemeldet`,
      results,
    });
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return NextResponse.json({ error: "Anfrage zu groß" }, { status: 413 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Ungültige Anfrage" }, { status: 400 });
    }
    if (error instanceof Error && error.name === "ZodError") {
      return NextResponse.json({ error: "Validierungsfehler", details: error }, { status: 400 });
    }
    logServerError("POST /api/signups", error);
    return NextResponse.json({ error: "Serverfehler" }, { status: 500 });
  }
}
