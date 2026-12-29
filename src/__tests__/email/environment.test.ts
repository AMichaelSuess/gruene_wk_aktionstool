/** What sendEmail() adds: the sender, and a mark in emails of development and staging */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChapterInfo } from "@/lib/chapter";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { mockModel, type MockClient } from "../prisma-mock";

interface Mail {
  from: { name: string; address: string };
  replyTo: string;
  subject: string;
  html: string;
  text: string;
}
const sendMail = vi.fn<(mail: Mail) => Promise<void>>();
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));
const mockPrisma = { emailLog: mockModel("emailLog", "create") } satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const HTML = '<!DOCTYPE html><html><head></head><body class="x"><p>Hallo</p></body></html>';

async function sent(hostname: string, nodeEnv = "production"): Promise<Mail> {
  vi.stubEnv("NODE_ENV", nodeEnv);
  const { sendEmail } = await import("@/lib/email");
  expect(await sendEmail({ chapter: { ...BERLIN_MITTE, hostname }, to: "a@example.org", subject: "Betreff", html: HTML, locale: "de", type: "CONFIRMATION" })).toBe(true);
  return sendMail.mock.calls[0][0];
}

beforeEach(() => {
  vi.unstubAllEnvs();
  sendMail.mockReset();
});

describe("emails of a test system", () => {
  it.each([
    "aktionen.example.org",
    "notstaging.example.org",
    "aktionen.staging.example.org",
    "localhost:3200",
  ])("%s → subject and content stay unchanged", async (hostname) => {
    expect(await sent(hostname)).toMatchObject({ subject: "Betreff", html: HTML, text: "Hallo" });
  });

  it("an address that starts with staging. → marks subject, HTML and text", async () => {
    const mail = await sent("staging.aktionen.example.org");
    expect(mail.subject).toBe("[STAGING] Betreff");
    expect(mail.html).toMatch(/<body class="x">\s*<div [^>]*>STAGING – /);
    expect(mail.text).toMatch(/^STAGING – .*\n\nHallo$/);
  });

  it("the development server → marks them as DEV, whatever the address", async () => {
    const mail = await sent("localhost:3200", "development");
    expect(mail.subject).toBe("[DEV] Betreff");
    expect(mail.html).toMatch(/<body class="x">\s*<div [^>]*>DEV – /);
    expect(mail.text).toMatch(/^DEV – .*\n\nHallo$/);
  });
});

describe("sender", () => {
  const send = async (changes: Partial<ChapterInfo>) => {
    vi.stubEnv("EMAIL_FROM", "platform@example.org");
    const { sendEmail } = await import("@/lib/email");
    const mail = { to: "a@example.org", subject: "", html: HTML, locale: "de", type: "CONFIRMATION" } as const;
    return sendEmail({ chapter: { ...BERLIN_MITTE, ...changes }, ...mail });
  };

  it("name of the chapter, address of the platform, replies to the chapter", async () => {
    await send({});
    expect(sendMail.mock.calls[0][0]).toMatchObject({
      from: { name: BERLIN_MITTE.senderName, address: "platform@example.org" },
      replyTo: BERLIN_MITTE.contactEmail,
    });
  });

  it("the own address of the chapter, if it has one", async () => {
    await send({ senderAddress: "actions@chapter.example" });
    expect(sendMail.mock.calls[0][0].from.address).toBe("actions@chapter.example");
  });

  it("an error of the mail server is logged without its message, which can name the recipient", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    sendMail.mockRejectedValue(Object.assign(new Error("550 <a@example.org> unknown"), { code: "EENVELOPE" }));
    expect(await send({})).toBe(false);
    const line = String(log.mock.calls[0][0]);
    expect(line).toContain("EENVELOPE");
    expect(line).not.toContain("a@example.org");
    log.mockRestore();
  });
});
