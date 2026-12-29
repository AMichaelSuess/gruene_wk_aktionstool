import nodemailer from "nodemailer";
import type { Locale } from "@/i18n/locales";
import { translator } from "@/i18n/messages";
import type { ChapterInfo } from "./chapter";
import { chapterDb } from "./chapter-db";
import { labelled, withEnvironmentBar } from "./environment";
import { platformConfig } from "./platform-config";
import { htmlToText } from "./plaintext";
import { failedStatus, STATUS_SENT } from "./email-log";
import { themeConfig } from "./theme";
import type { EmailType } from "@prisma/client";

const smtpSecure = process.env.SMTP_SECURE === "true";
// A mail catcher on this machine (Mailpit) has no TLS, and the mail never
// crosses a network. Exact names only: every other host needs encryption.
const smtpOnThisMachine = ["localhost", "127.0.0.1", "::1"].includes(process.env.SMTP_HOST ?? "");

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: smtpSecure,
  // Without implicit TLS (port 465), insist on STARTTLS: otherwise an attacker
  // on the network path could strip it and read the SMTP password and every
  // mail (cancel links, volunteer contact data) in cleartext.
  requireTLS: !smtpSecure && !smtpOnThisMachine,
  tls: { minVersion: "TLSv1.2" },
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD,
  },
});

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
    const { emailFrom, environment } = platformConfig();
    const markedHtml = environment
      ? withEnvironmentBar(html, environment, themeConfig(chapter.theme).email, translator(locale)(`email.environment.${environment}`))
      : html;
    await transporter.sendMail({
      // As an object, so nodemailer quotes the name: it is free text
      from: { name: chapter.senderName, address: emailFrom },
      to,
      subject: labelled(subject, environment),
      html: markedHtml,
      text: htmlToText(markedHtml),
      attachments,
    });

    await log(STATUS_SENT);
    return true;
  } catch (err) {
    await log(failedStatus(err));
    return false;
  }
}
