import nodemailer from "nodemailer";
import { prisma } from "./db";
import { htmlToText } from "./plaintext";
import { failedStatus, STATUS_SENT } from "./email-log";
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

const FROM_EMAIL = process.env.EMAIL_FROM || "aktionen@gruene-mitte.de";
const FROM_NAME = process.env.EMAIL_FROM_NAME || "Kreisvorstand B90/GRÜNE Berlin-Mitte";

interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  type: EmailType;
  actionId?: string;
  attachments?: { filename: string; content: string; contentType: string }[];
}

export async function sendEmail({ to, subject, html, type, actionId, attachments }: SendEmailParams) {
  try {
    await transporter.sendMail({
      from: `${FROM_NAME} <${FROM_EMAIL}>`,
      to,
      subject,
      html,
      text: htmlToText(html),
      attachments,
    });

    await prisma.emailLog.create({
      data: {
        type: type,
        recipientEmail: to,
        actionId: actionId || null,
        status: STATUS_SENT,
      },
    });

    return true;
  } catch (err) {
    await prisma.emailLog.create({
      data: {
        type: type,
        recipientEmail: to,
        actionId: actionId || null,
        status: failedStatus(err),
      },
    });
    return false;
  }
}
