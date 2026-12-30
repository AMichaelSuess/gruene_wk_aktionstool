import type { Locale } from "@/i18n/locales";
import { translator } from "@/i18n/messages";
import type { ChapterInfo } from "./chapter";
import { chapterDb } from "./chapter-db";
import { labelled, withEnvironmentBar } from "./environment";
import { platformConfig, testEnvironment } from "./platform-config";
import { htmlToText } from "./plaintext";
import { failedStatus, STATUS_SENT } from "./email-log";
import { transporter } from "./smtp";
import { themeConfig } from "./theme";
import type { EmailType } from "@prisma/client";
import { log } from "./log";

interface SendEmailParams {
  /** Named as the sender */
  chapter: ChapterInfo;
  to: string;
  subject: string;
  html: string;
  /** The one the email is written in */
  locale: Locale;
  type: EmailType;
  actionId?: string;
  attachments?: { filename: string; content: string; contentType: string }[];
}

export async function sendEmail({ chapter, to, subject, html, locale, type, actionId, attachments }: SendEmailParams) {
  const record = (status: string) => {
    const db = chapterDb(chapter.id);
    return db.emailLog.create({
      data: { chapterId: db.chapterId, type, recipientEmail: to, actionId: actionId || null, status },
    });
  };
  try {
    const { emailFrom } = platformConfig();
    const environment = testEnvironment(chapter);
    const markedHtml = environment
      ? withEnvironmentBar(html, environment, themeConfig(chapter.theme).email, translator(locale)(`email.environment.${environment}`))
      : html;
    await transporter().sendMail({
      // As an object, so nodemailer quotes the name: it is free text
      from: { name: chapter.senderName, address: emailFrom },
      // Nobody reads the mailbox of the sender address
      replyTo: chapter.contactEmail,
      to,
      subject: labelled(subject, environment),
      html: markedHtml,
      text: htmlToText(markedHtml),
      attachments,
    });

    await record(STATUS_SENT);
    log.debug("EMAIL_SENT", { chapterId: chapter.id, type });
    return true;
  } catch (err) {
    // Without the message, which can quote the recipient: it is in the email log
    const { code, responseCode } = err as { code?: unknown; responseCode?: unknown };
    // Mostly a typing mistake in the address. Everything else concerns every email
    const refusedRecipient = code === "EENVELOPE" && Number(responseCode) >= 500;
    log[refusedRecipient ? "warn" : "error"](
      "EMAIL_FAILED",
      { chapterId: chapter.id, type, code: typeof code === "string" ? code : undefined, responseCode: typeof responseCode === "number" ? responseCode : undefined },
      { perMinute: 5, about: String(code) }
    );
    await record(failedStatus(err));
    return false;
  }
}
