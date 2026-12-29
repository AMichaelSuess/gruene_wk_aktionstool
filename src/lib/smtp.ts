/** The mail servers: the one of the platform and those of chapters with their own */
import nodemailer from "nodemailer";
import { smtpServer } from "./platform-config";

type Transporter = ReturnType<typeof nodemailer.createTransport>;

const transporters = new Map<string | null, Transporter>();

/**
 * The connection for a profile, null = the server of the platform. Fails for a profile
 * that isn't set: emails of a chapter never go through a provider it didn't choose.
 */
export function transporterFor(profile: string | null): Transporter {
  const existing = transporters.get(profile);
  if (existing) return existing;

  const { host, port, secure, user, password } = smtpServer(profile);
  // A mail catcher on this machine (Mailpit) has no TLS, and the mail never
  // crosses a network. Exact names only: every other host needs encryption.
  const onThisMachine = ["localhost", "127.0.0.1", "::1"].includes(host ?? "");
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    // Without implicit TLS (port 465), insist on STARTTLS: otherwise an attacker
    // on the network path could strip it and read the SMTP password and every
    // mail (cancel links, volunteer contact data) in cleartext.
    requireTLS: !secure && !onThisMachine,
    tls: { minVersion: "TLSv1.2" },
    auth: { user, pass: password },
  });
  transporters.set(profile, transporter);
  return transporter;
}
