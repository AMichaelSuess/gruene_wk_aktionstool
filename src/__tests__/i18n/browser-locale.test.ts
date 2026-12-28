import { expect, it } from "vitest";
import { browserLocale } from "@/lib/visitor-locale";

it.each([
  ["de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7", "de"],
  ["en-GB, en;q=0.9, de;q=0.8", "en"],
  ["fr, en;q=0.5, de;q=0.8", "de"],
  ["EN", "en"],
  ["de;q=0.8,en;q=0.8", "de"],
  // "Not acceptable"
  ["de;q=0, en;q=0.1", "en"],
  ["de;q=nonsense", null],
  ["fr-FR,fr;q=0.9,*;q=0.1", null],
  ["den, eng", null],
  ["", null],
  [null, null],
])("%s → %s", (header, locale) => {
  expect(browserLocale(header)).toBe(locale);
});
