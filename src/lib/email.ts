import type { Locale } from "@/i18n/locales";
import { translator } from "@/i18n/messages";
import { logServerError } from "./audit";
import type { ChapterInfo } from "./chapter";
import { chapterDb } from "./chapter-db";
import { labelled, withEnvironmentBar } from "./environment";
import { platformConfig, testEnvironment } from "./platform-config";
import { htmlToText } from "./plaintext";
import { failedStatus, STATUS_SENT } from "./email-log";
import { transporterFor } from "./smtp";
import { themeConfig } from "./theme";
import type { EmailType } from "@prisma/client";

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
  const log = (status: string) => {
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
    await transporterFor(chapter.smtpProfile).sendMail({
      // As an object, so nodemailer quotes the name: it is free text
      from: { name: chapter.senderName, address: chapter.senderAddress ?? emailFrom },
      // Nobody reads the mailbox of the sender address
      replyTo: chapter.contactEmail,
      to,
      subject: labelled(subject, environment),
      html: markedHtml,
      text: htmlToText(markedHtml),
      attachments,
    });

    await log(STATUS_SENT);
    return true;
  } catch (err) {
    // Without the message, which can quote the recipient: it is in the email log
    const { code } = err as { code?: unknown };
    logServerError(`sendEmail (chapter ${chapter.id})`, Object.assign(new Error("An email was not sent, see the email log"), { code }));
    await log(failedStatus(err));
    return false;
  }
}
