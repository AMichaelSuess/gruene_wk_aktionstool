/**
 * Every page in the internal area sets its title via <PageHeader>.
 *
 * Hand-written title rows (title and buttons in one flex row without
 * wrapping) were wider than the screen on phones and shifted the whole
 * page including the header. PageHeader wraps; this test keeps a new page
 * from building its own <h1> again. It also keeps the pages equally wide: forms
 * put fields next to each other instead of making the page narrow.
 */
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";

const MANAGE = path.join(process.cwd(), "src", "app", "[locale]", "manage");

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return pages(full);
    return name === "page.tsx" ? [full] : [];
  });
}

describe("internal pages use PageHeader", () => {
  const files = pages(MANAGE);

  it("finds the pages", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  // The start page /manage only redirects and has no title
  const withContent = files.filter((f) => !readFileSync(f, "utf8").includes("redirect("));

  it.each(withContent.map((f) => [path.relative(MANAGE, f), f]))("%s", (_name, file) => {
    const src = readFileSync(file, "utf8");
    expect(src, "own <h1> instead of <PageHeader>").not.toMatch(/<h1[\s>]/);
    expect(src, "<PageHeader> is missing").toMatch(/<PageHeader[\s/>]/);
    expect(src, "the page is narrower than the others").not.toMatch(/^ {2,4}<div className="[^"]*\bmax-w-/m);
  });
});
