/**
 * Every handler has an entry in the isolation test (`npm run test:isolation`),
 * which needs a database and so doesn't run here. A new handler fails this test
 * until somebody has decided how it could leave its chapter.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { HANDLERS } from "../isolation/handlers";

it("lists every handler", () => {
  const root = path.join(process.cwd(), "src/app/api");
  const handlers = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((file) => path.basename(file) === "route.ts")
    .flatMap((file) => {
      const code = readFileSync(path.join(root, file), "utf8");
      const methods = [...code.matchAll(/^export (?:async )?(?:function|const) (?:\{ )?(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)\b/gm)].map((m) => m[1]);
      const destructured = /^export const \{([^}]*)\}/m.exec(code)?.[1].split(",").map((name) => name.trim()).filter(Boolean) ?? [];
      return [...new Set([...methods, ...destructured])].map((method) => `${method} /api/${path.dirname(file)}`);
    });
  expect(Object.keys(HANDLERS).sort()).toEqual(handlers.sort());
});
