/**
 * Runs all checks at the same time: `npm run check`.
 *
 * Every step runs to its end even if another one fails, so one run shows all
 * problems. The output of a step is printed in one piece when it is done.
 */
import { spawn } from "node:child_process";

const STEPS = [
  ["typecheck"],
  ["lint"],
  // By default Vitest takes almost every core, which slows down the lint step,
  // the longest one
  ["test", "--", "--maxWorkers=33%"],
  ["db:check-migrations"],
  // Needs PostgreSQL, unlike "test", which also runs in the Docker build
  ["test:isolation", { ISOLATION_PART: "1/4" }],
  ["test:isolation", { ISOLATION_PART: "2/4" }],
  ["test:isolation", { ISOLATION_PART: "3/4" }],
  ["test:isolation", { ISOLATION_PART: "4/4" }],
];

const seconds = (since) => `${((performance.now() - since) / 1000).toFixed(1)} s`;

function run([name, ...options]) {
  const args = options.filter((option) => typeof option === "string");
  const env = Object.assign({}, process.env, ...options.filter((option) => typeof option === "object"));
  const step = [name, ...options.flatMap((option) => (typeof option === "object" ? Object.values(option) : []))].join(" ");
  const start = performance.now();
  return new Promise((resolve) => {
    const child = spawn("npm", ["run", "--silent", name, ...args], {
      stdio: ["ignore", "pipe", "pipe"],
      // The steps write to a pipe, where most tools drop their colors
      env: process.stdout.isTTY && !process.env.NO_COLOR ? { ...env, FORCE_COLOR: "1" } : env,
    });
    const output = [];
    child.stdout.on("data", (chunk) => output.push(chunk));
    child.stderr.on("data", (chunk) => output.push(chunk));
    const finish = (ok) => {
      console.log(`\n${ok ? "✓" : "✗"} ${step} (${seconds(start)})`);
      process.stdout.write(Buffer.concat(output));
      resolve({ step, ok });
    };
    child.on("error", (error) => {
      output.push(Buffer.from(`${error.message}\n`));
      finish(false);
    });
    // A step ended by a signal has the code null and counts as failed
    child.on("close", (code) => finish(code === 0));
  });
}

const start = performance.now();
const results = await Promise.all(STEPS.map(run));
const failed = results.filter(({ ok }) => !ok).map(({ step }) => step);

console.log(failed.length ? `\nFailed: ${failed.join(", ")} (${seconds(start)})` : `\nAll checks passed (${seconds(start)})`);
// Not process.exit(): it could cut off output that is still being written
process.exitCode = failed.length ? 1 : 0;
