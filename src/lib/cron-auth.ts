import crypto from "crypto";
import { log } from "@/lib/log";

const MIN_SECRET_LENGTH = 32;

/**
 * Checks the `Authorization: Bearer <CRON_SECRET>` header of a cron request.
 *
 * Fails closed: without a CRON_SECRET of at least 32 characters every request
 * is rejected (otherwise a missing variable would make "Bearer undefined"
 * valid). Both sides are hashed so the comparison runs in constant time on
 * equal-length buffers.
 */
export function isCronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    log.error("CRON_LOCKED", { reason: `CRON_SECRET is missing or shorter than ${MIN_SECRET_LENGTH} characters` }, { perMinute: 1 });
    return false;
  }

  const given = req.headers.get("authorization") ?? "";
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(`Bearer ${secret}`).digest();
  if (crypto.timingSafeEqual(a, b)) return true;
  // A scanner, or a scheduled task with the wrong secret: then no emails are sent and nothing is deleted
  log.warn("CRON_REFUSED", { route: new URL(req.url).pathname }, { perMinute: 1 });
  return false;
}
