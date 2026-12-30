/** The mail server of the platform, which sends the emails of all chapters */
import nodemailer from "nodemailer";

let existing: ReturnType<typeof nodemailer.createTransport> | undefined;

export function transporter() {
  if (existing) return existing;

  const secure = process.env.SMTP_SECURE === "true";
  const host = process.env.SMTP_HOST;
  // A mail catcher on this machine (Mailpit) has no TLS, and the mail never
  // crosses a network. Exact names only: every other host needs encryption.
  const onThisMachine = ["localhost", "127.0.0.1", "::1"].includes(host ?? "");
  existing = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT) || 587,
    secure,
    // Without implicit TLS (port 465), insist on STARTTLS: otherwise an attacker
    // on the network path could strip it and read the SMTP password and every
    // mail (cancel links, volunteer contact data) in cleartext.
    requireTLS: !secure && !onThisMachine,
    tls: { minVersion: "TLSv1.2" },
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  return existing;
}
