/**
 * Security tests: SMTP only encrypted
 *
 * Without enforced STARTTLS an attacker on the network could suppress the
 * encryption and read the SMTP password and email contents.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { mockModel, type MockClient } from "../prisma-mock";

const createTransport = vi.fn(() => ({ sendMail: vi.fn() }));
vi.mock("nodemailer", () => ({ default: { createTransport } }));
const mockPrisma = {
  emailLog: mockModel("emailLog", "create"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

async function send(smtpProfile: string | null = null) {
  const { sendEmail } = await import("@/lib/email");
  return sendEmail({ chapter: { ...BERLIN_MITTE, smtpProfile }, to: "a@example.org", subject: "", html: "", locale: "de", type: "CONFIRMATION" });
}

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  createTransport.mockClear();
  mockPrisma.emailLog.create.mockReset();
});

describe("SMTP transport", () => {
  it("port 587 (SMTP_SECURE not set) → STARTTLS is required, at least TLS 1.2", async () => {
    vi.stubEnv("SMTP_SECURE", "");
    await send();
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ secure: false, requireTLS: true, tls: { minVersion: "TLSv1.2" } })
    );
  });

  it("port 465 (SMTP_SECURE=true) → direct TLS", async () => {
    vi.stubEnv("SMTP_SECURE", "true");
    await send();
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ secure: true, tls: { minVersion: "TLSv1.2" } })
    );
  });

  it.each([
    ["localhost", false],
    ["127.0.0.1", false],
    ["localhost.example.org", true],
    ["smtp.example.org", true],
    ["", true],
  ])("SMTP_HOST=%s → STARTTLS required: %s (only a mail catcher on this machine may do without)", async (host, requireTLS) => {
    vi.stubEnv("SMTP_SECURE", "");
    vi.stubEnv("SMTP_HOST", host);
    await send();
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ requireTLS }));
  });

  it("certificate verification stays enabled", async () => {
    await send();
    const options = (createTransport.mock.calls[0] as unknown[])[0] as { tls: Record<string, unknown> };
    expect(options.tls).not.toHaveProperty("rejectUnauthorized");
  });

  it("a chapter with its own mail server uses only that one, by the same rules", async () => {
    vi.stubEnv("SMTP_HOST", "localhost");
    vi.stubEnv("SMTP_PROFILE_LEIPZIG_HOST", "smtp.leipzig.example");
    vi.stubEnv("SMTP_PROFILE_LEIPZIG_USER", "leipzig");
    expect(await send("LEIPZIG")).toBe(true);
    expect(await send("LEIPZIG")).toBe(true);
    expect(createTransport).toHaveBeenCalledTimes(1);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ host: "smtp.leipzig.example", port: 587, requireTLS: true, auth: { user: "leipzig", pass: undefined } })
    );
  });

  it("a mail server that isn't set → the email fails instead of taking the one of the platform", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("SMTP_HOST", "smtp.example.org");
    expect(await send("LEIPZIG")).toBe(false);
    expect(createTransport).not.toHaveBeenCalled();
    expect(mockPrisma.emailLog.create.mock.calls[0][0].data.status).toBe("FAILED: The SMTP profile LEIPZIG is not set");
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});
