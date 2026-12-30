/** The texts of a campaign belong to its theme */
import { expect, it } from "vitest";
import { heroTexts, type ThemeTexts } from "@/lib/theme-texts";

it("a language without a translation shows the default language", () => {
  const german = { title: "Hallo", text: "Mach mit" };
  const texts: ThemeTexts = { de: german };
  expect(heroTexts(texts, "en")).toEqual(german);
  expect(heroTexts({ ...texts, en: { title: "Hello", text: "Join" } }, "en").title).toBe("Hello");
});
