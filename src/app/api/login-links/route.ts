import { after, NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { audit, emailPseudonym, logServerError } from "@/lib/audit";
import { apiError, rateLimited, validationError } from "@/lib/api-response";
import type { ApiErrorBody } from "@/lib/api-errors";
import { trustedAccount } from "@/lib/credentials";
import { sendEmail } from "@/lib/email";
import { getChapterSettings } from "@/lib/chapter-settings";
import { loginLinkEmail, type LoginLinkRecipient } from "@/lib/email-templates";
import { createLoginLink } from "@/lib/login-link";
import type { Locale } from "@/i18n/locales";
import { clientIp, createFailureCounter, createRateLimiter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { asMember, findAccount, loginMethodOf } from "@/lib/members";
import { loginLinkSchema } from "@/lib/validators";
import { showInDevelopment } from "@/lib/log";

const MAX_BODY_BYTES = 1024;
const WINDOW = 15 * 60 * 1000; // 15 minutes, as long as a link is valid
// Per IP. Not createRateLimiter: that one rejects every new key once it is
// full, so a flood from many addresses would keep all staff from logging in.
const requests = createFailureCounter(20, WINDOW);
// Per chapter and account, counted only for existing ones, so the map stays small. Whoever
// uses it up for someone else locks nobody out: the links are in the owner's
// mailbox and work.
const isEmailLimited = createRateLimiter(3, WINDOW);

// Addresses without an account get an email too, so the form could be used to
// send mail to strangers. Hence stricter limits in each chapter: per address and
// day, and for all of them together per hour. The second one also bounds the map of the
// first (at most 2,400 new addresses a day and chapter), and it never affects people who
// have an account.
const NEW_ADDRESS_MAILS_PER_DAY = 5;
const NEW_ADDRESSES_MAILS_PER_HOUR = 100;
const newAddressMails = createFailureCounter(NEW_ADDRESS_MAILS_PER_DAY, 24 * 60 * 60 * 1000);
const allNewAddressMails = createFailureCounter(NEW_ADDRESSES_MAILS_PER_HOUR, 60 * 60 * 1000);

/** Which limit forbids another email to an address without an account; null if none does. */
function newAddressLimit(chapterId: string, emailHash: string): "address" | "allNewAddresses" | null {
  const address = `${chapterId}|${emailHash}`;
  if (newAddressMails.isBlocked(address)) return "address";
  if (allNewAddressMails.isBlocked(chapterId)) return "allNewAddresses";
  newAddressMails.recordFailure(address);
  allNewAddressMails.recordFailure(chapterId);
  return null;
}

/**
 * Sends a login link: to the address of an active account, or to one that has
 * none in this chapter, whose link leads to "Konto anlegen" or to the question
 * whether to use an account from another chapter here. Inactive accounts get none.
 */
async function sendLoginLink(email: string, pageLocale: Locale | undefined, ip: string): Promise<void> {
  const chapter = await getChapterSettings();
  const account = await findAccount({ email });
  const user = asMember(account, chapter.id);
  const method = user && loginMethodOf(user);
  if (user && !method) {
    // The page doesn't say so, but whoever helps the person must be able to
    // find out. The log never contains the address itself.
    const reason = !user.active ? "inactive" : "role";
    audit("LOGIN_LINK_REFUSED", null, { chapterId: chapter.id, ip, emailHash: emailPseudonym(email), userId: user.id, reason });
    showInDevelopment(`No login link for ${email}: ${reason}`);
    return;
  }
  const who = user ? { userId: user.id } : { emailHash: emailPseudonym(email), newAddress: true };
  const limit = user ? (isEmailLimited(`${chapter.id}|${user.id}`) ? "address" : null) : newAddressLimit(chapter.id, emailPseudonym(email));
  if (limit) {
    audit("LOGIN_LINK_LIMITED", null, { chapterId: chapter.id, ...who, ip, limit });
    return;
  }

  // Never the language saved in the account: whoever asked is reading that page
  const locale = pageLocale ?? chapter.defaultLocale;
  const link = await createLoginLink(chapter, locale, email);
  // SMTP is usually not set up in development. Depends on NODE_ENV only:
  // a production log must never contain a link, whatever is configured.
  showInDevelopment(`Login link for ${email}: ${link}`);

  // Only the wording: what the link opens is decided again when it is used
  const recipient: LoginLinkRecipient = !method ? (account ? "join" : "newAccount") : method === "password" ? "staff" : "volunteer";
  const mail = loginLinkEmail(locale, chapter, link, recipient);
  const sent = await sendEmail({ chapter, to: email, ...mail, type: "LOGIN_LINK" });
  // sent: false = the mail server refused it, the reason is in the email log
  audit("LOGIN_LINK_SENT", null, { chapterId: chapter.id, ...who, ip, sent });
}

type PostResponse = NextResponse<{ step: "password"; needsConsent: boolean } | { step: "checkEmail" } | ApiErrorBody>;

/**
 * POST: first step of the login. Answers "checkEmail" for every address,
 * whether it has an account or not: everything that depends on the account
 * happens after the response, so its timing reveals nothing either. Only a
 * browser trusted for this very address gets "password".
 */
export async function POST(req: NextRequest): Promise<PostResponse> {
  const ip = clientIp(req);
  if (requests.isBlocked(ip)) {
    return rateLimited("POST /api/login-links");
  }
  requests.recordFailure(ip);

  try {
    const { email, locale } = loginLinkSchema.parse(await readJsonLimited(req, MAX_BODY_BYTES));

    const trusted = await trustedAccount(email);
    if (trusted) {
      return NextResponse.json({ step: "password", needsConsent: trusted.needsConsent });
    }

    after(async () => {
      try {
        await sendLoginLink(email, locale, ip);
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
