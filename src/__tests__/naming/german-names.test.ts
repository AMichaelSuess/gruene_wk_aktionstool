/**
 * Everything outside the user interface is English: identifiers, file
 * names, comments, test titles and developer docs (glossary of the domain
 * terms: docs/glossary.md). The texts of the UI are in messages/, so German
 * strings in the code of the app fail too; GERMAN_TEXTS in scan.ts lists the
 * exceptions. ESLint finds hard-coded text of any language in pages.
 *
 * German-baseline.json records what is still German. The test fails on
 * anything German that isn't in it, and on entries that are gone, so the
 * baseline only shrinks. After translating or renaming something:
 *
 *   npm run naming:baseline
 *
 * That rewrites the baseline, but refuses if anything German was added
 * overall (a file rename moves its entries, which is fine).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type Findings, listFiles, scan } from "./scan";

interface Baseline {
  files: string[];
  identifiers: Record<string, Record<string, number>>;
  comments: Record<string, number>;
  testTitles: Record<string, number>;
  texts: Record<string, number>;
  docs: Record<string, number>;
}

type Prose = "comments" | "testTitles" | "texts" | "docs";
const PROSE: Record<Prose, string> = { comments: "comments", testTitles: "test titles", texts: "texts in the code", docs: "doc paragraphs" };

const ROOT = process.cwd();
const BASELINE_PATH = join(ROOT, "src/__tests__/naming/german-baseline.json");
const { files, git } = listFiles(ROOT);
const findings = scan(ROOT, files);
const current = toBaseline(findings);

function toBaseline(f: Findings): Baseline {
  const counts = (r: Record<string, string[]>) => sorted(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.length])));
  return {
    files: [...f.files].sort(),
    identifiers: sorted(Object.fromEntries(Object.entries(f.identifiers).map(([k, v]) => [k, sorted(v)]))),
    comments: counts(f.comments),
    testTitles: counts(f.testTitles),
    texts: counts(f.texts),
    docs: counts(f.docs),
  };
}

function sorted<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));
}

function totals(b: Baseline) {
  const sum = (r: Record<string, number>) => Object.values(r).reduce((a, n) => a + n, 0);
  return {
    "file names": b.files.length,
    identifiers: Object.values(b.identifiers).reduce((a, r) => a + sum(r), 0),
    comments: sum(b.comments),
    "test titles": sum(b.testTitles),
    "texts in the code": sum(b.texts),
    "doc paragraphs": sum(b.docs),
  };
}

function readBaseline(): Baseline | null {
  return existsSync(BASELINE_PATH) ? (JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as Baseline) : null;
}

const baseline = readBaseline();

if (process.env.UPDATE_GERMAN_BASELINE) {
  describe("German baseline", () => {
    it("is rewritten, as long as nothing German was added overall", () => {
      if (baseline) {
        const before = totals(baseline);
        const after = totals(current);
        const added = Object.entries(after)
          .filter(([k, n]) => n > before[k as keyof typeof before])
          .map(([k, n]) => `${k}: ${before[k as keyof typeof before]} → ${n}`);
        expect(added, "More German than in the baseline: translate it instead").toEqual([]);
      }
      writeFileSync(BASELINE_PATH, `${JSON.stringify(current, null, 2)}\n`);
    });
  });
} else {
  /** Without git (Docker build), e2e/ and docs/ aren't there: their entries can't be checked. */
  const checkable = (file: string) => git || existsSync(join(ROOT, file));
  const base: Baseline = baseline ?? { files: [], identifiers: {}, comments: {}, testTitles: {}, texts: {}, docs: {} };
  const UPDATE = "npm run naming:baseline";

  describe("No German outside the user interface", { timeout: 30_000 }, () => {
    it("has a baseline", () => {
      expect(baseline, `missing ${BASELINE_PATH}: ${UPDATE}`).not.toBeNull();
    });

    it("no new German file names", () => {
      expect(current.files.filter((f) => !base.files.includes(f))).toEqual([]);
    });

    it("no new German identifiers", () => {
      const added = Object.entries(current.identifiers).flatMap(([file, names]) =>
        Object.entries(names)
          .filter(([name, n]) => n > (base.identifiers[file]?.[name] ?? 0))
          .map(([name, n]) => `${file}: ${name} (declared ${n}×, baseline ${base.identifiers[file]?.[name] ?? 0})`)
      );
      expect(added).toEqual([]);
    });

    for (const key of Object.keys(PROSE) as Prose[]) {
      it(`no new German ${PROSE[key]}`, () => {
        const added = Object.entries(findings[key])
          .filter(([file, texts]) => texts.length > (base[key][file] ?? 0))
          .map(([file, texts]) => `${file}: ${texts.length}, baseline ${base[key][file] ?? 0}:\n${texts.map((t) => `    ${t}`).join("\n")}`);
        expect(added).toEqual([]);
      });
    }

    it(`baseline lists only what is still German (else: ${UPDATE})`, () => {
      const gone = [
        ...base.files.filter((f) => checkable(f) && !current.files.includes(f)).map((f) => `file name ${f}`),
        ...Object.entries(base.identifiers).flatMap(([file, names]) =>
          checkable(file)
            ? Object.entries(names)
                .filter(([name, n]) => (current.identifiers[file]?.[name] ?? 0) < n)
                .map(([name]) => `${file}: ${name}`)
            : []
        ),
        ...(Object.keys(PROSE) as Prose[]).flatMap((key) =>
          Object.entries(base[key])
            .filter(([file, n]) => checkable(file) && (current[key][file] ?? 0) < n)
            .map(([file]) => `${file}: ${PROSE[key]}`)
        ),
      ];
      expect(gone).toEqual([]);
    });
  });
}
