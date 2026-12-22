import { describe, expect, it } from "vitest";
import { initials } from "@/lib/initials";

describe("initials", () => {
  it("abbreviates first and last name", () => {
    expect(initials("Michael Schultze")).toBe("M.S.");
  });

  it("takes the first and last of several names", () => {
    expect(initials("Anna Maria von Berg")).toBe("A.B.");
  });

  it("handles a single name, whitespace and umlauts", () => {
    expect(initials("  Özlem  ")).toBe("Ö.");
    expect(initials("ernst   über")).toBe("E.Ü.");
    expect(initials("Hans-Peter Müller")).toBe("H.M.");
  });

  it("returns nothing for an empty name", () => {
    expect(initials("   ")).toBe("");
  });
});
