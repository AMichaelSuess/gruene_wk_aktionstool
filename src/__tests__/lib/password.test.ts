/** Generated passwords (src/lib/password.ts) */
import { describe, expect, it } from "vitest";
import { generatePassword } from "@/lib/password";
import { userSchema } from "@/lib/validators";

describe("generatePassword", () => {
  it("four groups of characters that can't be mixed up, different every time", () => {
    const passwords = Array.from({ length: 200 }, generatePassword);
    for (const password of passwords) expect(password).toMatch(/^[a-km-np-z2-9]{5}(-[a-km-np-z2-9]{5}){3}$/);
    expect(new Set(passwords).size).toBe(200);
  });

  it("meets the password rules", () => {
    const user = { name: "Erna", email: "erna@example.org", role: "EXPERT", password: generatePassword() };
    expect(userSchema.safeParse(user).success).toBe(true);
  });
});
