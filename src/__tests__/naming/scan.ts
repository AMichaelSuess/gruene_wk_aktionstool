/**
 * Collects everything German that doesn't belong there: declared
 * identifiers, file names, comments, test titles, paragraphs of the
 * developer docs, and text in the code of the app. What people read is in
 * messages/de.json and messages/en.json.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { isGermanName, isGermanProse } from "./german-words";

export interface Findings {
  /** Paths whose file name (any segment) is German */
  files: string[];
  /** Per file: German declared identifiers and how often each is declared */
  identifiers: Record<string, Record<string, number>>;
  /** Per file: German comments (consecutive line comments count as one) */
  comments: Record<string, string[]>;
  /** Per file: German titles of describe/it/test */
  testTitles: Record<string, string[]>;
  /** Per file in src/, without tests: German strings and JSX text */
  texts: Record<string, string[]>;
  /** Per Markdown file: German paragraphs, headings, list items and table rows */
  docs: Record<string, string[]>;
}

/** Top-level folders of the repository that are scanned (others: root files only). */
export const ROOTS = ["src", "e2e", "prisma", "public", "docs", ".github"];

/** Kept German on purpose: user-facing content, or German by design. */
const EXEMPT = [
  /^docs\/anleitung-wahlkampfexperten\./, // guide for the campaign experts (UI)
  /^docs\/Anleitung /, // its PDF
  /^docs\/glossary\.md$/, // maps the German UI terms to the English code terms
  /^prisma\/migrations\//, // applied migrations can't change
  /^public\/fonts\//, // third-party font names (`GrueneTypeNeue`)
  /^src\/__tests__\/naming\/german-words\.ts$/, // the word list itself
];

/** German on purpose: read, stored or versioned, but not a text of the UI that belongs in messages/. */
const GERMAN_TEXTS = [
  /-de\.tsx$/, // legal pages, one component per language
  /^src\/lib\/consent\.ts$/, // versioned consent texts, one per language
  /^src\/lib\/chapter-defaults\.ts$/, // hero texts per language, which a chapter can replace
  /^src\/lib\/(chapter-import|initial-districts)\.ts$/, // old names of environment variables
  /^src\/lib\/(categories|district-match)\.ts$/, // words people write in Excel files
  /^src\/lib\/filter-params\.ts$/, // links shared before the English names
  /^src\/app\/\[locale\]\/manage\/actions\/page\.tsx$/, // filters saved before the English names; ESLint checks its text
  /^src\/lib\/anonymize\.ts$/, // stored name of deleted accounts, never shown
];

const SKIP_DIRS = new Set(["node_modules", ".next", ".next-e2e", "test-results", "playwright-report", "dist", "coverage", ".git"]);

/**
 * The files to check, relative to the repository root. With git: tracked
 * files plus new files in the code folders (untracked notes elsewhere aren't
 * checked). Without git (Docker build): every file below the scanned roots,
 * which there lack e2e/ and docs/ (.dockerignore).
 */
export function listFiles(root: string): { files: string[]; git: boolean } {
  const git = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" });
  let files: string[];
  if (git.status === 0) {
    const untracked = new Set(
      spawnSync("git", ["ls-files", "-z", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" }).stdout.split("\0")
    );
    files = git.stdout
      .split("\0")
      .filter(Boolean)
      .filter((f) => !untracked.has(f) || /^(src|e2e|prisma|public)\//.test(f))
      .filter((f) => existsSync(join(root, f)));
  } else {
    files = walk(root, "");
  }
  const inScope = (f: string) => !f.includes("/") || ROOTS.includes(f.split("/")[0]);
  return { files: files.filter(inScope).filter((f) => !EXEMPT.some((e) => e.test(f))).sort(), git: git.status === 0 };
}

function walk(root: string, dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) || (!dir && !ROOTS.includes(entry.name)) ? [] : walk(root, path);
    return [path];
  });
}

const CODE = /\.(ts|tsx|mts|cts|js|mjs|cjs)$/;

export function scan(root: string, files: string[]): Findings {
  const findings: Findings = { files: [], identifiers: {}, comments: {}, testTitles: {}, texts: {}, docs: {} };
  const add = (key: "comments" | "testTitles" | "texts" | "docs", file: string, texts: string[]) => {
    const german = texts.filter(isGermanProse).map((t) => t.replace(/\s+/g, " ").trim().slice(0, 100));
    if (german.length) findings[key][file] = german;
  };

  for (const file of files) {
    if (file.split("/").some(isGermanName)) findings.files.push(file);
    const name = file.split("/").pop() ?? file;
    if (CODE.test(file)) {
      const text = readFileSync(join(root, file), "utf8");
      const code = scanCode(file, text);
      if (Object.keys(code.identifiers).length) findings.identifiers[file] = code.identifiers;
      add("comments", file, code.comments);
      add("testTitles", file, code.testTitles);
      if (/^src\/(?!__tests__\/)/.test(file) && !GERMAN_TEXTS.some((e) => e.test(file))) add("texts", file, code.texts);
    } else if (file.endsWith(".md")) {
      add("docs", file, markdownBlocks(readFileSync(join(root, file), "utf8")));
    } else {
      const style = commentStyle(file, name);
      if (style) add("comments", file, lineComments(readFileSync(join(root, file), "utf8"), style));
    }
  }
  return findings;
}

/** Comment syntax of the non-code files that have comments. */
function commentStyle(file: string, name: string): RegExp | "block" | null {
  if (/^(Dockerfile|\.dockerignore|\.gitignore|\.env\.example)$/.test(name) || /\.(ya?ml|toml|conf)$/.test(file)) return /^\s*#(.*)$/;
  if (file.endsWith(".prisma")) return /^\s*\/\/(.*)$/;
  if (file.endsWith(".sql")) return /^\s*--(.*)$/;
  if (file.endsWith(".css")) return "block";
  return null;
}

/** Consecutive comment lines form one comment. */
function lineComments(text: string, style: RegExp | "block"): string[] {
  if (style === "block") return [...text.matchAll(/\/\*([\s\S]*?)\*\//g)].map((m) => m[1]);
  const blocks: string[] = [];
  let current: string[] = [];
  for (const line of text.split("\n")) {
    const m = style.exec(line);
    if (m) current.push(m[1]);
    else if (current.length) {
      blocks.push(current.join(" "));
      current = [];
    }
  }
  if (current.length) blocks.push(current.join(" "));
  return blocks;
}

/** Paragraphs, headings, list items and table rows, without code blocks. */
function markdownBlocks(text: string): string[] {
  const blocks: string[] = [];
  let current: string[] = [];
  let fenced = false;
  const flush = () => {
    if (current.length) blocks.push(current.join(" "));
    current = [];
  };
  for (const line of text.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      flush();
      fenced = !fenced;
    } else if (fenced) {
      continue;
    } else if (!line.trim()) {
      flush();
    } else if (/^\s*(#+\s|[-*+]\s|\d+\.\s|\|)/.test(line)) {
      flush();
      current.push(line);
      if (/^\s*(#|\|)/.test(line)) flush();
    } else {
      current.push(line);
    }
  }
  flush();
  return blocks;
}

const TEST_FUNCTIONS = new Set(["describe", "it", "test"]);
const DIRECTIVE = /^\s*(eslint-|@ts-|prettier-|istanbul |@vitest-|#region|#endregion|<reference)/;

function scanCode(file: string, text: string) {
  const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const identifiers: Record<string, number> = {};
  const testTitles: string[] = [];
  const texts: string[] = [];
  const commentStarts = new Set<number>();
  const ranges: ts.CommentRange[] = [];

  const declare = (name: ts.Node | undefined) => {
    if (name && ts.isIdentifier(name) && isGermanName(name.text)) identifiers[name.text] = (identifiers[name.text] ?? 0) + 1;
  };

  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node) || ts.isStringLiteral(node) || ts.isTemplateLiteralToken(node)) texts.push(node.text);
    if (!ts.isJsxText(node)) {
      // Trailing: comments on the line of the previous token (`code(); // …`, `{/* … */}` in JSX)
      const found = [...(ts.getTrailingCommentRanges(text, node.pos) ?? []), ...(ts.getLeadingCommentRanges(text, node.pos) ?? [])];
      for (const range of found) {
        if (!commentStarts.has(range.pos)) {
          commentStarts.add(range.pos);
          ranges.push(range);
        }
      }
    }
    if (
      ts.isVariableDeclaration(node) ||
      ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isClassDeclaration(node) ||
      ts.isClassExpression(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isEnumDeclaration(node) ||
      ts.isEnumMember(node) ||
      ts.isParameter(node) ||
      ts.isPropertySignature(node) ||
      ts.isPropertyDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isMethodSignature(node) ||
      ts.isGetAccessorDeclaration(node) ||
      ts.isSetAccessorDeclaration(node) ||
      ts.isPropertyAssignment(node) ||
      ts.isBindingElement(node) ||
      ts.isTypeParameterDeclaration(node) ||
      ts.isImportClause(node) ||
      ts.isNamespaceImport(node)
    ) {
      declare(node.name);
    } else if (ts.isImportSpecifier(node) && node.propertyName) {
      declare(node.name); // import { a as b }: b is a name chosen here
    } else if (ts.isCallExpression(node) && isTestCall(node.expression)) {
      const title = node.arguments[0];
      if (title && (ts.isStringLiteral(title) || ts.isNoSubstitutionTemplateLiteral(title))) testTitles.push(title.text);
      else if (title && ts.isTemplateExpression(title)) testTitles.push([title.head.text, ...title.templateSpans.map((s) => s.literal.text)].join(" "));
    }
    node.getChildren(source).forEach(visit);
  };
  visit(source);

  // Consecutive line comments (only whitespace and one line break between) form one comment
  const comments: string[] = [];
  let previous: ts.CommentRange | undefined;
  for (const range of ranges.sort((a, b) => a.pos - b.pos)) {
    const raw = text.slice(range.pos, range.end);
    const body = raw
      .replace(/^\/\*\*?|\*\/$/g, "")
      .replace(/^\/\/\/?/, "")
      .replace(/^\s*\* ?/gm, "");
    const joins =
      previous?.kind === ts.SyntaxKind.SingleLineCommentTrivia &&
      range.kind === ts.SyntaxKind.SingleLineCommentTrivia &&
      /^[ \t]*\r?\n[ \t]*$/.test(text.slice(previous.end, range.pos));
    if (DIRECTIVE.test(body)) {
      previous = undefined;
      continue;
    }
    if (joins && comments.length) comments[comments.length - 1] += ` ${body}`;
    else comments.push(body);
    previous = range;
  }
  return { identifiers, comments, testTitles, texts };
}

function isTestCall(callee: ts.Expression): boolean {
  let base = callee;
  while (ts.isPropertyAccessExpression(base) || ts.isCallExpression(base)) base = ts.isCallExpression(base) ? base.expression : base.expression;
  return ts.isIdentifier(base) && TEST_FUNCTIONS.has(base.text);
}
