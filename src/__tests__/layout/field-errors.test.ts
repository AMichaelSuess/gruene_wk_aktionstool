/**
 * Errors of single fields look the same everywhere: a FieldError in German,
 * never the browser's own bubble (src/components/ui/useFieldError.ts).
 */
import { readdirSync, readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { translator } from "@/i18n/messages";
import { fieldErrorText, type CheckedField } from "@/lib/error-text";

const SRC = path.join(process.cwd(), "src");
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));

/** Raw tags in lower case: Input, Select and Textarea handle it themselves */
function rawFields(source: string): string[] {
  return [...source.matchAll(/<(?:input|select|textarea)\b[\s\S]*?\/?>(?=\s*(?:\n|<|\{|\)))/g)].map(([tag]) => tag);
}
const CHECKED = /\s(?:required|minLength|pattern|min|max)\b|type="(?:email|url)"/;

describe("field errors", () => {
  it("every raw field the browser checks uses the hook", () => {
    const unstyled = files.filter((file) => {
      const source = readFileSync(path.join(SRC, file), "utf8");
      return rawFields(source).some((tag) => CHECKED.test(tag) && !/fieldProps|readOnly/.test(tag));
    });
    expect(unstyled).toEqual([]);
  });

  it.each<[string, CheckedField, string]>([
    ["empty", { type: "text", validity: { valueMissing: true } }, "Bitte fülle dieses Feld aus"],
    ["nothing selected", { type: "select-one", validity: { valueMissing: true } }, "Bitte wähle etwas aus"],
    ["email", { type: "email", validity: { typeMismatch: true } }, "Bitte gib eine gültige E-Mail-Adresse ein"],
    ["too short", { type: "password", validity: { tooShort: true }, minLength: 12 }, "Bitte gib mindestens 12 Zeichen ein"],
    ["below the minimum", { type: "number", validity: { rangeUnderflow: true }, min: "1" }, "Der kleinste mögliche Wert ist 1"],
    ["fraction", { type: "number", validity: { stepMismatch: true } }, "Bitte gib eine ganze Zahl ein"],
    ["half a date", { type: "date", validity: { badInput: true, valueMissing: true } }, "Bitte gib ein vollständiges Datum ein"],
    ["anything else", { type: "text", validity: { patternMismatch: true } }, "Bitte prüfe deine Eingabe"],
  ])("text for: %s", (_, field, text) => {
    expect(fieldErrorText(translator("de"), field)).toBe(text);
  });
});
