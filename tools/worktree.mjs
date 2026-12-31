/**
 * A second working copy with everything of its own, so work in it disturbs
 * neither the main copy nor another worktree:
 *
 *   npm run worktree -- new <name>      creates it next to the main copy
 *   npm run worktree -- remove <name>   deletes it, its branch and its databases
 *
 * "new" branches off main, copies the development database, writes a .env with
 * free ports and installs the packages. If a step fails, it undoes the others.
 * "remove" refuses while something in the worktree would be lost.
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import net from "node:net";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { parseEnv } from "node:util";
// The driver of @prisma/adapter-pg
import pg from "pg";

const USAGE = "Usage: npm run worktree -- new|remove <name>";
const FIRST_DEV_PORT = 3210;
// The E2E app of a worktree is this far above its dev server, its mail server another 25 (e2e/env.ts)
const E2E_OFFSET = 100;
const MAIL_OFFSET = 25;
// More would reach 3325, the mail server of the main copy
const MAX_WORKTREES = 15;
// Ignored by Git and made again by a command. Any other ignored file may be somebody's work
const GENERATED = /^(\.env|\.next|\.next-e2e|node_modules|next-env\.d\.ts|[^/]+\.tsbuildinfo|playwright-report|test-results|coverage|out|e2e\/\.auth)\/?$/;

/** A reason to stop that needs no stack trace */
class Refusal extends Error {}

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trimEnd();
const gitSucceeds = (cwd, ...args) => {
  try {
    execFileSync("git", args, { cwd, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

/** Paths of all working copies, the main copy first */
function workingCopies() {
  return git(".", "worktree", "list", "--porcelain")
    .split("\n")
    .filter((line) => line.startsWith("worktree "))
    .map((line) => line.slice("worktree ".length));
}

function readEnv(folder) {
  const file = join(folder, ".env");
  return existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
}

const databaseOf = (url) => new URL(url).pathname.slice(1);
const urlOf = (url, database) => Object.assign(new URL(url), { pathname: database }).toString();
const portOf = (address) => Number(new URL(address).port || 80);

function names(main, name) {
  // Together with the names of the test databases, which end in _e2e and _shadow
  if (!/^[a-z][a-z0-9-]{0,29}$/.test(name ?? "")) throw new Refusal(`${USAGE}\nThe name has up to 30 lower-case letters, digits and hyphens.`);
  if (/(^|-)(e2e|shadow)$/.test(name)) throw new Refusal("A name can't end in e2e or shadow: the test databases are called that.");
  const { DATABASE_URL: url, NEXTAUTH_URL: address } = readEnv(main);
  if (!url || !address) throw new Refusal(`DATABASE_URL or NEXTAUTH_URL is missing in ${join(main, ".env")}`);
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Refusal("DATABASE_URL is not on this computer. Only a local development database is copied.");
  const database = `${databaseOf(url)}_${name.replaceAll("-", "_")}`;
  return { folder: `${main}-${name}`, branch: name, mainUrl: url, mainPort: portOf(address), database, databases: [database, `${database}_e2e`, `${database}_shadow`] };
}

/** Runs `work` with a connection to a database */
async function connected(url, work) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

const serverUrl = (url) => urlOf(url, "postgres");

const existingDatabases = (url, databases) =>
  connected(serverUrl(url), async (client) => {
    const { rows } = await client.query("SELECT datname FROM pg_database WHERE datname = ANY($1)", [databases]);
    return rows.map(({ datname }) => datname);
  });

const dropDatabases = (url, databases) =>
  connected(serverUrl(url), async (client) => {
    for (const database of databases) await client.query(`DROP DATABASE IF EXISTS ${client.escapeIdentifier(database)}`);
  });

/** Not with CREATE DATABASE … TEMPLATE, which fails while the dev server of the main copy is connected */
async function copyDatabase(url, target) {
  await connected(serverUrl(url), (client) => client.query(`CREATE DATABASE ${client.escapeIdentifier(target)}`));
  const { hostname, port, username, password } = new URL(url);
  // As variables, because everybody on the computer sees the arguments of a program
  const env = { ...process.env, PGHOST: hostname, PGPORT: port || "5432", PGUSER: decodeURIComponent(username), PGPASSWORD: decodeURIComponent(password) };
  const dump = spawn("pg_dump", ["--no-owner", "--no-privileges", databaseOf(url)], { env, stdio: ["ignore", "pipe", "inherit"] });
  const restore = spawn("psql", ["--quiet", "--no-psqlrc", "--set=ON_ERROR_STOP=1", target], { env, stdio: ["pipe", "ignore", "inherit"] });
  const done = (child, program) =>
    new Promise((resolve, reject) => {
      child.on("error", (error) => reject(new Error(`${program} doesn't start. It comes with the PostgreSQL client.`, { cause: error })));
      child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`${program} failed`))));
    });
  await Promise.all([done(dump, "pg_dump"), done(restore, "psql"), pipeline(dump.stdout, restore.stdin)]);
}

/** Listening instead of connecting: under WSL a connection to a closed port can hang */
function isFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.listen(port, () => server.close(() => resolve(true)));
  });
}

/** The first port nobody listens on and no other working copy has in its .env, running or not */
async function freeDevPort(folders) {
  const taken = folders.map(readEnv).flatMap(({ NEXTAUTH_URL: address }) => (address ? [portOf(address)] : []));
  for (let port = FIRST_DEV_PORT; port < FIRST_DEV_PORT + MAX_WORKTREES; port++) {
    if (taken.includes(port)) continue;
    const e2ePort = port + E2E_OFFSET;
    const free = await Promise.all([port, e2ePort, e2ePort + MAIL_OFFSET].map(isFree));
    if (free.every(Boolean)) return port;
  }
  throw new Refusal("No free port left. Remove a worktree that is no longer needed.");
}

/** The .env of the main copy with the database and the ports of the worktree */
function envFor(main, values) {
  const replaced = [...Object.keys(values), "E2E_DATABASE_URL", "SHADOW_DATABASE_URL"];
  const lines = readFileSync(join(main, ".env"), "utf8")
    .split("\n")
    .filter((line) => !replaced.some((name) => line.startsWith(`${name}=`)));
  return [...Object.entries(values).map(([name, value]) => `${name}="${value}"`), ...lines].join("\n");
}

async function create(main, name) {
  const { folder, branch, mainUrl, mainPort, database, databases } = names(main, name);
  if (existsSync(folder)) throw new Refusal(`${folder} already exists.`);
  if (gitSucceeds(main, "show-ref", "--verify", "--quiet", `refs/heads/${branch}`)) throw new Refusal(`The branch ${branch} already exists.`);
  const existing = await existingDatabases(mainUrl, databases);
  if (existing.length > 0) throw new Refusal(`These databases already exist: ${existing.join(", ")}`);
  const port = await freeDevPort(workingCopies());
  const address = `http://localhost:${port}`;

  // The last step first
  const undo = [];
  try {
    console.log(`Creating ${folder} on the branch ${branch}`);
    git(main, "worktree", "add", "--quiet", "-b", branch, folder, "main");
    undo.push(() => git(main, "branch", "-D", branch), () => git(main, "worktree", "remove", "--force", folder));

    console.log(`Copying the database to ${database}`);
    undo.push(() => dropDatabases(mainUrl, [database]));
    await copyDatabase(mainUrl, database);
    await connected(urlOf(mainUrl, database), (client) =>
      client.query("UPDATE chapter_domains SET hostname = regexp_replace(hostname, $1, $2)", [`:${mainPort}$`, `:${port}`]),
    );

    const env = envFor(main, { DATABASE_URL: urlOf(mainUrl, database), NEXTAUTH_URL: address, E2E_PORT: port + E2E_OFFSET });
    writeFileSync(join(folder, ".env"), env, { mode: 0o600 });

    console.log("Installing the packages");
    execFileSync("npm", ["ci", "--prefer-offline", "--no-audit", "--no-fund", "--loglevel=error"], { cwd: folder, stdio: "inherit" });
    // Types of the routes, which lint and the type check need
    execFileSync("npx", ["next", "typegen"], { cwd: folder, stdio: "ignore" });
  } catch (error) {
    console.error("Failed, undoing what was created");
    for (const step of undo.reverse()) await step();
    throw error;
  }

  const hosts = await connected(urlOf(mainUrl, database), (client) => client.query('SELECT hostname FROM chapter_domains WHERE "isPrimary" ORDER BY "createdAt"'));
  console.log(`
Ready:
  Folder      ${folder}
  Branch      ${branch}
  Database    ${database} (a copy of ${databaseOf(mainUrl)})
  Dev server  cd ${folder} && npm run dev -- -p ${port}
  Chapters    ${hosts.rows.map(({ hostname }) => `http://${hostname}`).join(", ")}
  E2E tests   on port ${port + E2E_OFFSET}, also while those of another copy run`);
}

async function remove(main, name) {
  const { folder, branch, mainUrl, databases } = names(main, name);
  if (!workingCopies().includes(folder)) throw new Refusal(`${folder} is not a worktree of this repository.`);

  const problems = [];
  const changed = git(folder, "status", "--porcelain");
  if (changed) problems.push(`Uncommitted changes:\n${changed}`);
  const ignored = git(folder, "-c", "core.quotePath=false", "status", "--porcelain", "--ignored")
    .split("\n")
    .filter((line) => line.startsWith("!! "))
    .map((line) => line.slice(3))
    .filter((file) => !GENERATED.test(file));
  if (ignored.length > 0) problems.push(`Files that Git ignores and nothing would bring back:\n${ignored.join("\n")}`);
  const current = git(folder, "branch", "--show-current");
  if (current !== branch) problems.push(`It is on ${current || "no branch"} instead of ${branch}.`);
  const missing = git(main, "log", "--oneline", `main..${git(folder, "rev-parse", "HEAD")}`);
  if (missing) problems.push(`Commits that are not in main:\n${missing}`);
  const { DATABASE_URL: url, NEXTAUTH_URL: address, E2E_PORT: e2ePort } = readEnv(folder);
  if (url && databaseOf(url) !== databases[0]) problems.push(`Its .env names the database ${databaseOf(url)} instead of ${databases[0]}.`);
  // One that was created by hand may have the ports of the main copy
  const mainAddress = readEnv(main).NEXTAUTH_URL;
  const ports = [address !== mainAddress && address ? portOf(address) : null, e2ePort ? Number(e2ePort) : null].filter(Boolean);
  for (const port of ports) if (!(await isFree(port))) problems.push(`Something is still running on port ${port}, stop it first.`);
  if (problems.length > 0) throw new Refusal(`Nothing was removed from ${folder}.\n\n${problems.join("\n\n")}`);

  // The databases first: if that fails, the folder is still there for another try
  const existing = await existingDatabases(mainUrl, databases);
  await dropDatabases(mainUrl, existing);
  // Out of the folder that is about to go
  process.chdir(main);
  git(main, "worktree", "remove", folder);
  // -D, because -d compares with the branch the main copy is on. Every commit is in main, see above
  git(main, "branch", "-D", branch);
  console.log(`Removed ${folder}, the branch ${branch} and the databases ${existing.join(", ") || "(none)"}`);
}

const [command, name, ...rest] = process.argv.slice(2);
try {
  const action = { new: create, remove }[command];
  if (!action || rest.length > 0) throw new Refusal(USAGE);
  const [main] = workingCopies();
  await action(realpathSync(main), name);
} catch (error) {
  if (!(error instanceof Refusal)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
