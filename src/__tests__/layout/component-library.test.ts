/**
 * src/components/ui/ is the only place where the elements of the UI are built:
 * pages use them instead of copying their classes, and the showcase
 * (/manage/platform/showcase) has every one of them.
 */
import { readdirSync, readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const SRC = path.join(process.cwd(), "src");
const LIBRARY = "components/ui/";
const SHOWCASE = "app/[locale]/manage/platform/showcase/";
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll(path.sep, "/"))
  .filter((file) => file.endsWith(".tsx") && !file.startsWith("__tests__/"));
const read = (file: string) => readFileSync(path.join(SRC, file), "utf8");
const pages = files.filter((file) => !file.startsWith(LIBRARY));

/** Built by hand, and what to use instead. `except`: files with a reason to do it */
const BY_HAND: { what: string; pattern: RegExp; use: string; except?: string[] }[] = [
  { what: "checkbox", pattern: /type="checkbox"|role="checkbox"/, use: "Checkbox" },
  { what: "radio button", pattern: /type="radio"/, use: "ChoiceGroup" },
  { what: "select", pattern: /<select\b/, use: "Select" },
  { what: "textarea", pattern: /<textarea\b/, use: "Textarea" },
  { what: "table", pattern: /<(?:table|thead|tbody|th)\b/, use: "Table" },
  { what: "dialog", pattern: /<dialog\b/, use: "Dialog" },
  { what: "group of fields", pattern: /<(?:fieldset|legend)\b/, use: "FieldGroup" },
  {
    what: "card",
    pattern: /(?:bg-white[^"`]*rounded-card|rounded-card[^"`]*bg-white)[^"`]*(?:border-line|shadow-ui)/,
    use: "Card",
    // Examples of corners and shadows
    except: [`${SHOWCASE}Basics.tsx`],
  },
  { what: "notice", pattern: /rounded-card[^"`]*bg-muted/, use: "Notice" },
  { what: "button in a link", pattern: /<(?:Link|a|AnyLink|TextLink)\b(?:[^<>]|=>)*>\s*<Button\b/, use: "ButtonLink" },
  { what: "look of a button", pattern: /shadow-ui[^"`]*hover:press|<button\b[^>]*bg-primary/, use: "Button or ButtonLink" },
  { what: "color outside of the theme", pattern: /\b(?:bg|text|border)-(?:red|green|blue|yellow)-\d/, use: "danger, success, info, warning" },
  { what: "corner outside of the theme", pattern: /\brounded-(?:sm|md|lg|xl|2xl|3xl)\b/, use: "rounded-card, rounded-control, …" },
];

describe("component library", () => {
  it("finds the files", () => {
    expect(pages.length).toBeGreaterThan(50);
  });

  it.each(BY_HAND)("no page builds a $what by hand, but uses $use", ({ pattern, except = [] }) => {
    expect(pages.filter((file) => !except.includes(file) && pattern.test(read(file)))).toEqual([]);
  });

  it("the showcase has every component", () => {
    const showcase = files.filter((file) => file.startsWith(SHOWCASE)).map(read).join("\n");
    const components = files.filter((file) => file.startsWith(LIBRARY) && /export default (?:function|\w+;)/.test(read(file)));
    expect(components.length).toBeGreaterThan(20);
    const missing = components
      .map((file) => file.slice(LIBRARY.length, -".tsx".length))
      // The Toaster itself is in the layout, the showcase calls `toast`
      .filter((name) => (name === "Toaster" ? !showcase.includes("toast.success(") : !new RegExp(`<${name}[\\s>]`).test(showcase)));
    expect(missing).toEqual([]);
  });

  it("every component is used outside of the showcase", () => {
    const used = files.filter((file) => !file.startsWith(SHOWCASE)).map(read).join("\n");
    const names = files.filter((file) => file.startsWith(LIBRARY) && !file.endsWith("signals.tsx")).map((file) => file.slice(LIBRARY.length, -".tsx".length));
    expect(names.filter((name) => !new RegExp(`<${name}[\\s>]`).test(used))).toEqual([]);
  });
});
