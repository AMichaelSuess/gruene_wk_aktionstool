/**
 * Security tests: SMTP only encrypted
 *
 * Without enforced STARTTLS an attacker on the network could suppress the
 * encryption and read the SMTP password and email contents.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockModel, type MockClient } from "../prisma-mock";

const createTransport = vi.fn(() => ({ sendMail: vi.fn() }));
vi.mock("nodemailer", () => ({ default: { createTransport } }));
const mockPrisma = {
  emailLog: mockModel("emailLog", "create"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  createTransport.mockClear();
});

describe("SMTP transport", () => {
  it("port 587 (SMTP_SECURE not set) → STARTTLS is required, at least TLS 1.2", async () => {
    vi.stubEnv("SMTP_SECURE", "");
    await import("@/lib/email");
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ secure: false, requireTLS: true, tls: { minVersion: "TLSv1.2" } })
    );
  });

  it("port 465 (SMTP_SECURE=true) → direct TLS", async () => {
    vi.stubEnv("SMTP_SECURE", "true");
    await import("@/lib/email");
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
    await import("@/lib/email");
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ requireTLS }));
  });

  it("certificate verification stays enabled", async () => {
    await import("@/lib/email");
    const options = (createTransport.mock.calls[0] as unknown[])[0] as { tls: Record<string, unknown> };
    expect(options.tls).not.toHaveProperty("rejectUnauthorized");
  });
});
