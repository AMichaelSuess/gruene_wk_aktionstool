/**
 * The message files: every text exists in every language, with the same
 * placeholders, and can be read by the ICU parser. A mistake would otherwise
 * only show up on the page, as a key or an empty spot.
 */
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";
import { describe, expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";
import { MESSAGES, translator } from "@/i18n/messages";
import { isGermanName } from "../naming/german-words";

type Tree = { [key: string]: string | Tree };

/** "common.pageTitle" → text */
function flatten(tree: Tree, prefix = ""): [key: string, text: string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [[prefix + key, value] as [string, string]] : flatten(value, `${prefix}${key}.`)
  );
}

/**
 * The placeholders and tags of a text, with their kind. The choices of a
 * `select` belong to them, the forms of a `plural` don't: languages have
 * different ones.
 */
function placeholders(elements: MessageFormatElement[]): string[] {
  return elements.flatMap((element) => {
    switch (element.type) {
      case TYPE.literal:
      case TYPE.pound:
        return [];
      case TYPE.tag:
        return [`<${element.value}>`, ...placeholders(element.children)];
      case TYPE.select:
        return [
          `${element.value}: select ${Object.keys(element.options).sort().join("|")}`,
          ...Object.values(element.options).flatMap((option) => placeholders(option.value)),
        ];
      case TYPE.plural:
        return [`${element.value}: plural`, ...Object.values(element.options).flatMap((option) => placeholders(option.value))];
      default:
        return [`${element.value}: ${TYPE[element.type]}`];
    }
  });
}

const signature = (text: string) => [...new Set(placeholders(parse(text)))].sort();

const texts = Object.fromEntries(LOCALES.map((locale) => [locale, new Map(flatten(MESSAGES[locale]))]));

describe("message files", () => {
  it("have the same keys in every language", () => {
    for (const locale of LOCALES) {
      expect([...texts[locale].keys()].sort(), locale).toEqual([...texts.en.keys()].sort());
    }
  });

  it("have English keys", () => {
    expect([...texts.en.keys()].filter((key) => key.split(".").some(isGermanName))).toEqual([]);
  });

  it.each(LOCALES)("%s: no text is empty or has spaces around it", (locale) => {
    expect([...texts[locale]].filter(([, text]) => text !== text.trim() || text === "")).toEqual([]);
  });

  it("have the same placeholders in every language, in valid ICU format", () => {
    for (const [key, text] of texts.en) {
      for (const locale of LOCALES) {
        expect(signature(texts[locale].get(key)!), `${locale}: ${key}`).toEqual(signature(text));
      }
    }
  });
});

describe("the check of the placeholders", () => {
  it("notices another name, tag or choice, but not another order or plural form", () => {
    const same = (a: string, b: string) => expect(signature(a)).toEqual(signature(b));
    const different = (a: string, b: string) => expect(signature(a)).not.toEqual(signature(b));
    same("{a} and {b}", "{b} und {a}");
    same("{n, plural, one {# action} other {# actions}}", "{n, plural, =0 {keine} one {# Aktion} other {# Aktionen}}");
    different("{name}", "{nam}");
    different("<link>here</link>", "here");
    different("{n, plural, other {#}}", "{n}");
    different("{t, select, A {a} other {o}}", "{t, select, B {a} other {o}}");
  });
});

describe("translator", () => {
  it("fills in the texts of the language", () => {
    expect(translator("de")("common.pageTitle", { chapter: "Köln" })).toBe("Wahlkampfaktionen – Köln");
    expect(translator("en")("common.pageTitle", { chapter: "Köln" })).toBe("Campaign actions – Köln");
  });
});
