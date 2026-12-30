/** The emails e2e/smtp-sink.ts has accepted, as a person would read them. */
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { expect } from "@playwright/test";

// Next to the stored logins, which Git ignores too
export const MAIL_DIR = "e2e/.auth/mail";
export const MAILBOX_DOMAIN = "@mailbox.e2e.test";

export interface StoredMail {
  to: string;
  /** Headers and body, one character per byte */
  raw: string;
}

export interface Mail {
  from: string;
  replyTo: string;
  subject: string;
  /** The part without HTML */
  text: string;
  /** Every link in the HTML part */
  links: string[];
}

const utf8 = (bytes: string) => Buffer.from(bytes, "latin1").toString("utf8");
const quotedPrintable = (text: string) => text.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
const base64 = (text: string) => Buffer.from(text, "base64").toString("latin1");

/** "=?UTF-8?Q?Gr=C3=BCne?=" → "Grüne" */
function decodeHeader(value: string): string {
  const joined = value.replace(/\?=\s+=\?/g, "?==?");
  return utf8(joined.replace(/=\?utf-8\?([QB])\?([^?]*)\?=/gi, (_, kind: string, text: string) => (kind.toUpperCase() === "B" ? base64(text) : quotedPrintable(text.replaceAll("_", " ")))));
}

function split(part: string) {
  const end = part.indexOf("\r\n\r\n");
  const head = part.slice(0, end).replace(/\r\n[ \t]+/g, " ");
  const header = (name: string) => decodeHeader(new RegExp(`^${name}: *(.*)$`, "im").exec(head)?.[1].trim() ?? "");
  return { header, body: part.slice(end + 4) };
}

/** The first part of a type, in however many multiparts it is wrapped */
function find(part: string, type: string): string | null {
  const { header, body } = split(part);
  const contentType = header("Content-Type");
  const boundary = /boundary="?([^";]+)"?/i.exec(contentType)?.[1];
  if (boundary) {
    for (const inner of body.split(`--${boundary}`).slice(1, -1)) {
      const found = find(inner.replace(/^\r\n/, ""), type);
      if (found !== null) return found;
    }
    return null;
  }
  if (!contentType.startsWith(type)) return null;
  const encoding = header("Content-Transfer-Encoding").toLowerCase();
  return utf8(encoding === "base64" ? base64(body) : encoding === "quoted-printable" ? quotedPrintable(body) : body);
}

function parse({ raw }: StoredMail): Mail {
  const { header } = split(raw);
  const html = find(raw, "text/html") ?? "";
  return {
    from: header("From"),
    replyTo: header("Reply-To"),
    subject: header("Subject"),
    text: find(raw, "text/plain") ?? "",
    links: [...html.matchAll(/href="([^"]*)"/g)].map(([, href]) => href.replaceAll("&amp;", "&")),
  };
}

/** All emails to the address so far, the oldest first */
export function mailsTo(address: string): Mail[] {
  return readdirSync(MAIL_DIR)
    .sort()
    .map((file) => JSON.parse(readFileSync(join(MAIL_DIR, file), "utf8")) as StoredMail)
    .filter(({ to }) => to === address)
    .map(parse);
}

/** Waits for the next email: `count` is how many there are then. Many are sent after the response */
export async function nextMail(address: string, count = 1): Promise<Mail> {
  await expect.poll(() => mailsTo(address).length, { message: `emails to ${address}` }).toBe(count);
  return mailsTo(address)[count - 1];
}

/** The only link in the email whose address contains `part` */
export function linkIn(mail: Mail, part: string): string {
  const links = [...new Set(mail.links.filter((link) => link.includes(part)))];
  expect(links, `links with "${part}" in "${mail.subject}"`).toHaveLength(1);
  return links[0];
}
