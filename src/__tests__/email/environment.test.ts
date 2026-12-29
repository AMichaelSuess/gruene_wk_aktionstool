/** Emails of development and staging are marked, emails of production are not */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { mockModel, type MockClient } from "../prisma-mock";

interface Mail {
  subject: string;
  html: string;
  text: string;
}
const sendMail = vi.fn<(mail: Mail) => Promise<void>>();
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));
const mockPrisma = { emailLog: mockModel("emailLog", "create") } satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const HTML = '<!DOCTYPE html><html><head></head><body class="x"><p>Hallo</p></body></html>';

async function sent(appUrl: string, nodeEnv = "production"): Promise<Mail> {
  vi.stubEnv("NEXTAUTH_URL", appUrl);
  vi.stubEnv("NODE_ENV", nodeEnv);
  const { sendEmail } = await import("@/lib/email");
  expect(await sendEmail({ chapter: BERLIN_MITTE, to: "a@example.org", subject: "Betreff", html: HTML, locale: "de", type: "CONFIRMATION" })).toBe(true);
  return sendMail.mock.calls[0][0];
}

beforeEach(() => {
  vi.unstubAllEnvs();
  sendMail.mockReset();
});

describe("emails of a test system", () => {
  it.each([
    "https://aktionen.example.org",
    "https://aktionen.example.org/staging.",
    "https://notstaging.example.org",
    "http://localhost:3200",
    "",
    "no address",
  ])("NEXTAUTH_URL=%s → subject and content stay unchanged", async (appUrl) => {
    expect(await sent(appUrl)).toMatchObject({ subject: "Betreff", html: HTML, text: "Hallo" });
  });

  it("an address that starts with staging. → marks subject, HTML and text", async () => {
    const mail = await sent("https://staging.aktionen.example.org");
    expect(mail.subject).toBe("[STAGING] Betreff");
    expect(mail.html).toMatch(/<body class="x">\s*<div [^>]*>STAGING – /);
    expect(mail.text).toMatch(/^STAGING – .*\n\nHallo$/);
  });

  it("the development server → marks them as DEV, whatever the address", async () => {
    const mail = await sent("http://localhost:3200", "development");
    expect(mail.subject).toBe("[DEV] Betreff");
    expect(mail.html).toMatch(/<body class="x">\s*<div [^>]*>DEV – /);
    expect(mail.text).toMatch(/^DEV – .*\n\nHallo$/);
  });
});
