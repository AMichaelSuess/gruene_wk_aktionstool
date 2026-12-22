/**
 * Data protection officer in the privacy policy
 *
 * Missing DPO details fall back to the Berlin-Mitte defaults. If a contact
 * form (DPO_CONTACT_URL) is given, email and phone may be missing – but then
 * without a fallback, otherwise someone else's contact details would appear
 * in the privacy policy.
 */
import { describe, it, expect, vi, afterEach } from "vitest";

async function loadConfig() {
  vi.resetModules();
  const { districtConfig } = await import("@/lib/district-config");
  return districtConfig;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("DPO contact details", () => {
  it("without details → Berlin-Mitte defaults (previous behavior)", async () => {
    vi.stubEnv("DPO_EMAIL", "");
    vi.stubEnv("DPO_PHONE", "");
    vi.stubEnv("DPO_CONTACT_URL", "");

    const config = await loadConfig();

    expect(config.dpoEmail).toBe("datenschutz@gruene-berlin.de");
    expect(config.dpoPhone).toBe("02224/988290");
    expect(config.dpoContactUrl).toBe("");
  });

  it("with a contact form → email and phone empty instead of the Berlin fallback", async () => {
    vi.stubEnv("DPO_EMAIL", "");
    vi.stubEnv("DPO_PHONE", "");
    vi.stubEnv("DPO_CONTACT_URL", "https://example.org/datenschutz/kontakt/");

    const config = await loadConfig();

    expect(config.dpoEmail).toBe("");
    expect(config.dpoPhone).toBe("");
    expect(config.dpoContactUrl).toBe("https://example.org/datenschutz/kontakt/");
  });

  it("with a contact form and email → both are used", async () => {
    vi.stubEnv("DPO_EMAIL", "dsb@example.org");
    vi.stubEnv("DPO_PHONE", "");
    vi.stubEnv("DPO_CONTACT_URL", "https://example.org/datenschutz/kontakt/");

    const config = await loadConfig();

    expect(config.dpoEmail).toBe("dsb@example.org");
    expect(config.dpoPhone).toBe("");
  });

  it("reads the former German name while the new one is missing", async () => {
    vi.stubEnv("DPO_EMAIL", "");
    vi.stubEnv("DSB_EMAIL", "alt@example.org");
    vi.stubEnv("DPO_CONTACT_URL", "");

    const config = await loadConfig();

    expect(config.dpoEmail).toBe("alt@example.org");
  });
});
