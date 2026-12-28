/**
 * Every path the code calls or links to (fetch, href, router.push,
 * redirect, links in emails) must lead to an existing page, API route
 * or file in public/.
 *
 * The handler tests import routes by their file path and never check
 * whether the URL a page calls actually arrives there. A typo or a
 * forgotten path after moving a route would otherwise only show up in
 * the browser.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import ts from "typescript";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "src");
const APP = path.join(SRC, "app");
const PUBLIC = path.join(ROOT, "public");

// Stands for a substituted value (`${id}`) in a template string
const PLACEHOLDER = "\u0000";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** Routes from src/app: segments without route groups like "(public)" and without the language, which the code never writes. */
function collectRoutes(fileName: "page.tsx" | "route.ts"): string[][] {
  return walk(APP)
    .filter((f) => path.basename(f) === fileName)
    .map((f) =>
      path
        .relative(APP, path.dirname(f))
        .split(path.sep)
        .filter((s) => s !== "" && s !== "[locale]" && !/^\(.*\)$/.test(s))
    );
}

function matches(route: string[], segments: string[]): boolean {
  for (let i = 0; i < route.length; i++) {
    const r = route[i];
    if (/^\[\[\.\.\..+\]\]$/.test(r)) return true; // optional catch-all
    if (/^\[\.\.\..+\]$/.test(r)) return segments.length > i; // catch-all
    if (i >= segments.length) return false;
    if (/^\[.+\]$/.test(r)) continue; // dynamic segment: any value
    // A substituted value only matches a dynamic segment
    if (segments[i] !== r) return false;
  }
  return route.length === segments.length;
}

interface PathLiteral {
  value: string;
  where: string;
}

/** All string and template literals that look like an app path. */
function collectPathLiterals(): PathLiteral[] {
  const files = walk(SRC).filter(
    (f) => /\.(ts|tsx)$/.test(f) && !f.includes(`${path.sep}__tests__${path.sep}`)
  );
  const found: PathLiteral[] = [];

  for (const file of files) {
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);

    const visit = (node: ts.Node) => {
      let text: string | null = null;
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
        text = node.text;
      } else if (ts.isTemplateExpression(node)) {
        text = node.head.text + node.templateSpans.map((s) => PLACEHOLDER + s.literal.text).join("");
      }
      if (text !== null) {
        // `${baseUrl}/privacy`: a value before the first "/" is the origin
        const value = text.startsWith(PLACEHOLDER + "/") ? text.slice(1) : text;
        if (/^\/[a-z]/.test(value)) {
          const { line } = source.getLineAndCharacterOfPosition(node.getStart());
          found.push({ value, where: `${path.relative(ROOT, file)}:${line + 1}` });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

/** Path segments without query, hash and trailing slash. */
function toSegments(value: string): string[] | null {
  const pathname = value.split(/[?#]/)[0].replace(/\/+$/, "");
  // Not a path but a pattern (proxy matcher) or text
  if (/[\s:(),*]/.test(pathname)) return null;
  return pathname.split("/").slice(1);
}

describe("links and API calls", () => {
  // Without the page that answers every other address with 404
  const pages = collectRoutes("page.tsx").filter((route) => route[0] !== "[...missing]");
  const apiRoutes = collectRoutes("route.ts");
  const literals = collectPathLiterals();

  it("finds the paths in the code", () => {
    // Guards against a scanner that silently stops finding anything
    expect(literals.filter((l) => l.value.startsWith("/api/")).length).toBeGreaterThan(30);
    expect(literals.filter((l) => l.value.startsWith("/manage/")).length).toBeGreaterThan(20);
  });

  it("every path leads to a page, API route or file in public/", () => {
    const broken = literals.filter(({ value }) => {
      const segments = toSegments(value);
      if (segments === null) return false;
      // "/manage/users/" (startsWith check in the proxy): prefix of at least one route
      if (value.split(/[?#]/)[0].endsWith("/")) {
        return ![...pages, ...apiRoutes].some(
          (r) => r.length > segments.length && matches(r.slice(0, segments.length), segments)
        );
      }
      if (segments[0] === "api") return !apiRoutes.some((r) => matches(r, segments));
      if (pages.some((r) => matches(r, segments))) return false;
      return !(segments.every((s) => !s.includes(PLACEHOLDER)) && existsSync(path.join(PUBLIC, ...segments)));
    });

    expect(
      broken.map((b) => `${b.where}  ${b.value.replaceAll(PLACEHOLDER, "${…}")}`),
      "Paths without a matching page, API route or file"
    ).toEqual([]);
  });
});
