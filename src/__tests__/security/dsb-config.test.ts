/**
 * Datenschutzbeauftragte*r in der Datenschutzerklärung
 *
 * Fehlende DSB-Angaben fallen auf die Berlin-Mitte-Defaults zurück. Ist ein
 * Kontaktformular (DPO_CONTACT_URL) angegeben, dürfen E-Mail und Telefon
 * fehlen – dann aber ohne Fallback, sonst stünden fremde Kontaktdaten in der
 * Datenschutzerklärung.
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

describe("DSB-Kontaktdaten", () => {
  it("ohne Angaben → Berlin-Mitte-Defaults (bisheriges Verhalten)", async () => {
    vi.stubEnv("DPO_EMAIL", "");
    vi.stubEnv("DPO_PHONE", "");
    vi.stubEnv("DPO_CONTACT_URL", "");

    const config = await loadConfig();

    expect(config.dpoEmail).toBe("datenschutz@gruene-berlin.de");
    expect(config.dpoPhone).toBe("02224/988290");
    expect(config.dpoContactUrl).toBe("");
  });

  it("mit Kontaktformular → E-Mail und Telefon leer statt Berlin-Fallback", async () => {
    vi.stubEnv("DPO_EMAIL", "");
    vi.stubEnv("DPO_PHONE", "");
    vi.stubEnv("DPO_CONTACT_URL", "https://example.org/datenschutz/kontakt/");

    const config = await loadConfig();

    expect(config.dpoEmail).toBe("");
    expect(config.dpoPhone).toBe("");
    expect(config.dpoContactUrl).toBe("https://example.org/datenschutz/kontakt/");
  });

  it("mit Kontaktformular und E-Mail → beides wird übernommen", async () => {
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
