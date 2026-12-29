/**
 * Rehearses the migrations of the release with several chapters on throwaway
 * databases next to DATABASE_URL: `npm run db:rehearse-migrations`. It reads
 * and changes no existing database.
 *
 * - production's current state with invented data, upgraded one release at a time
 * - the same, all migrations in one go
 * - an empty database, and a second run on it that changes nothing
 *
 * The data must be the same before and after (prisma/fingerprint-uuids.sql).
 */
import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
// The driver of @prisma/adapter-pg: runs files with several statements, which Prisma can't
import pg from "pg";

const PRODUCTION = "20261205140000_aktion_alle_wahlkreise";
const BEFORE = "20261228140000_saved_language";
const FIRST_CHAPTER_ID = "0197a000-0000-7000-8000-000000000001";

if (existsSync(".env")) process.loadEnvFile(".env");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing in .env");
const base = new URL(process.env.DATABASE_URL);
const urlOf = (name) => Object.assign(new URL(base), { pathname: name }).toString();
const migrations = readdirSync("prisma/migrations").filter((name) => /^\d/.test(name)).sort();
const read = (file) => readFileSync(file, "utf8");
const run = promisify(execFile);
const work = mkdtempSync(join(tmpdir(), "rehearsal-"));

const problems = [];
const check = (name, ok) => {
  console.log(`${ok ? "✓" : "✗"} ${name}`);
  if (!ok) problems.push(name);
};

/** Runs `prisma migrate deploy`, like the container, with the migrations up to `last`. */
async function deploy(name, last) {
  const dir = mkdtempSync(join(work, "deploy-"));
  for (const migration of migrations.filter((m) => m <= last)) cpSync(join("prisma/migrations", migration), join(dir, migration), { recursive: true });
  cpSync("prisma/migrations/migration_lock.toml", join(dir, "migration_lock.toml"));
  const config = join(dir, "prisma.config.mjs");
  writeFileSync(
    config,
    `export default ${JSON.stringify({ schema: resolve("prisma/schema.prisma"), migrations: { path: dir }, datasource: { url: urlOf(name) } })};`
  );
  const { stdout } = await run("npx", ["prisma", "migrate", "deploy", "--config", config]);
  return stdout;
}

async function withDatabase(suffix, work) {
  const name = `rehearsal_${process.pid}_${suffix}`;
  const admin = new pg.Client({ connectionString: base.toString() });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  try {
    const query = async (sql) => {
      const client = new pg.Client({ connectionString: urlOf(name) });
      await client.connect();
      try {
        const result = await client.query(sql);
        return Array.isArray(result) ? [] : result.rows;
      } finally {
        await client.end();
      }
    };
    return await work(name, query);
  } finally {
    await admin.query(`DROP DATABASE "${name}"`);
    await admin.end();
  }
}

const LATEST = migrations[migrations.length - 1];
const fingerprint = async (query) => JSON.stringify(await query(read("prisma/fingerprint-uuids.sql")), null, 1);

/** What the foreign keys and the fingerprint don't show. */
async function checkResult(label, query) {
  const [ids] = await query(`SELECT count(*)::int AS n, count(*) FILTER (WHERE "legacyId" IS NULL)::int AS missing FROM actions`);
  check(`${label}: every action keeps its old ID`, ids.n === 60 && ids.missing === 0);
  const tables = await query(`SELECT table_name AS name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'chapterId'`);
  const other = await Promise.all(tables.map(({ name }) => query(`SELECT 1 FROM "${name}" WHERE "chapterId" <> '${FIRST_CHAPTER_ID}'`)));
  check(`${label}: ${tables.length} tables belong to the first chapter`, tables.length === 14 && other.every((rows) => rows.length === 0));
  const [members] = await query(`SELECT count(*)::int AS n, (SELECT count(*)::int FROM users WHERE email NOT LIKE '%@geloescht.invalid') AS people FROM memberships`);
  check(`${label}: everyone but deleted people is a member`, members.n > 0 && members.n === members.people);
  const textIds = await query(
    `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name <> '_prisma_migrations'
     AND data_type = 'text' AND (column_name = 'id' OR column_name LIKE '%Id') AND column_name <> 'legacyId'`
  );
  check(`${label}: no ID is text any more`, textIds.length === 0);
}

const COUNTS = `SELECT (SELECT count(*) FROM %s) AS n`;
const countsOf = async (query, tables) => (await Promise.all(tables.map((t) => query(COUNTS.replace("%s", t))))).map(([row]) => row.n).join(" ");
const GERMAN = "users teams user_teams wahlkreise aktionen aktion_teams anmeldungen email_logs aktion_statistiken aktion_statistik_teams".split(" ");
const ENGLISH = "users teams user_teams districts actions action_teams signups email_logs action_statistics action_statistic_teams".split(" ");

async function stepByStep() {
  return withDatabase("steps", async (name, query) => {
    await deploy(name, PRODUCTION);
    await query(read("tools/rehearsal-data.sql"));
    const counts = await countsOf(query, GERMAN);
    await deploy(name, BEFORE);
    // What the app adds when it runs on this state: the chapter and the tokens
    await query(`
      INSERT INTO chapters SELECT (jsonb_populate_record(NULL::chapters, (
        SELECT jsonb_object_agg(column_name, CASE udt_name WHEN 'int4' THEN '12' WHEN 'float8' THEN '52.5' ELSE '"text"' END::jsonb)
        FROM information_schema.columns WHERE table_name = 'chapters' AND is_nullable = 'NO'
      ) || '{"id": "${FIRST_CHAPTER_ID}", "createdAt": "2026-12-28", "updatedAt": "2026-12-28", "embedDomains": ["https://example.org"]}')).*;
      INSERT INTO login_tokens SELECT (jsonb_populate_record(NULL::login_tokens, '{"id": "cmlogin000000000000000001", "tokenHash": "a", "email": "admin@example.org", "createdAt": "2026-12-28", "expiresAt": "2026-12-28", "failedAttempts": 0, "locale": "DE"}')).*;
      INSERT INTO password_tokens SELECT (jsonb_populate_record(NULL::password_tokens, '{"id": "cmpass0000000000000000001", "tokenHash": "a", "userId": "cmadmin000000000000000001", "createdAt": "2026-12-28", "expiresAt": "2026-12-28", "sessionVersion": 0}')).*;
      INSERT INTO account_tokens SELECT (jsonb_populate_record(NULL::account_tokens, '{"id": "cmacco0000000000000000001", "tokenHash": "a", "email": "person1@example.org", "createdAt": "2026-12-28", "expiresAt": "2026-12-28"}')).*;`);
    const before = await fingerprint(query);
    check("step by step: the fingerprint sees the data", JSON.parse(before).length === 15 && before.includes('"row_count": "615"'));
    await deploy(name, LATEST);
    const after = await fingerprint(query);
    check("step by step: same data before and after", before === after);
    if (before !== after) console.log(before, after);
    await query(`UPDATE signups SET "lastName" = "lastName" || '.' WHERE id = (SELECT min(id::text)::uuid FROM signups)`);
    check("step by step: the fingerprint notices one changed value", after !== (await fingerprint(query)));
    check("step by step: same row counts as in production's state", counts === (await countsOf(query, ENGLISH)));
    const [chapter] = await query(`SELECT count(*)::int AS n, min(status::text) AS status FROM chapters`);
    check("step by step: the existing chapter is live", chapter.n === 1 && chapter.status === "LIVE");
    await checkResult("step by step", query);
  });
}

async function inOneGo() {
  return withDatabase("jump", async (name, query) => {
    await deploy(name, PRODUCTION);
    await query(read("tools/rehearsal-data.sql"));
    const counts = await countsOf(query, GERMAN);
    await deploy(name, LATEST);
    check("in one go: same row counts", counts === (await countsOf(query, ENGLISH)));
    const [chapter] = await query(`SELECT count(*)::int AS n, min(status::text) AS status FROM chapters WHERE "shortName" IS NULL`);
    check("in one go: the first chapter waits for its settings", chapter.n === 1 && chapter.status === "DRAFT");
    await checkResult("in one go", query);
  });
}

async function empty() {
  return withDatabase("empty", async (name, query) => {
    await deploy(name, LATEST);
    const first = await fingerprint(query);
    const output = await deploy(name, LATEST);
    check("empty database: the second start changes nothing", output.includes("No pending migrations") && first === (await fingerprint(query)));
  });
}

try {
  const results = await Promise.allSettled([stepByStep(), inOneGo(), empty()]);
  for (const result of results) if (result.status === "rejected") problems.push(String(result.reason?.stderr || result.reason));
} finally {
  rmSync(work, { recursive: true, force: true });
}
if (problems.length) {
  console.error(`\nFailed:\n${problems.join("\n")}`);
  process.exitCode = 1;
}
