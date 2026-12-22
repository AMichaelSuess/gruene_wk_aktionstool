import { describe, expect, it } from "vitest";
import { initials } from "@/lib/initialen";

describe("initialen", () => {
  it("kürzt Vor- und Nachname", () => {
    expect(initials("Michael Schultze")).toBe("M.S.");
  });

  it("nimmt bei mehreren Namen den ersten und letzten", () => {
    expect(initials("Anna Maria von Berg")).toBe("A.B.");
  });

  it("kommt mit einem einzelnen Namen, Leerraum und Umlauten zurecht", () => {
    expect(initials("  Özlem  ")).toBe("Ö.");
    expect(initials("ernst   über")).toBe("E.Ü.");
    expect(initials("Hans-Peter Müller")).toBe("H.M.");
  });

  it("liefert für einen leeren Namen nichts", () => {
    expect(initials("   ")).toBe("");
  });
});
