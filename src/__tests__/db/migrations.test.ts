/**
 * Migrations are append-only and keep the data.
 *
 * - A migration already applied in production never runs again, so editing
 *   one changes nothing there and makes the next fresh database differ from
 *   production. The applied ones are pinned by hash.
 * - Prisma can't tell a rename from "drop and add", so a generated migration
 *   for a renamed model or field drops the table or column with all its
 *   data. New migrations may only rename. A migration that really has to
 *   delete data says so in a line `-- data loss reviewed: <reason>`.
 *
 * That the migrations build exactly schema.prisma is checked against a
 * database by `npm run db:check-migrations`.
 */
import { createHash } from "crypto";
import { readdirSync, readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const MIGRATIONS = path.join(process.cwd(), "prisma", "migrations");

// First 16 hex digits of the SHA-256 of each applied migration.sql
const APPLIED: Record<string, string> = {
  "20260318163336_init": "7945a7b3574344fe",
  "20260319000000_user_teams_many_to_many": "b362cae068363161",
  "20260319120000_add_aktion_statistik": "f99a738a7ce4bf3e",
  "20260320000000_allow_null_team_id": "2a27506267df7515",
  "20260320173606": "c3a7987eb12f98e5",
  "20260320184121_make_statistik_teamid_optional": "14d8b08bd47e7dd9",
  "20260324000000_add_cancel_token": "0137353fed6f00c6",
  "20260324225003_add_abmeldung_email_typ": "b6b729d8cff79214",
  "20260328121334_add_erinnerung_email_typ": "18cdc2d1eb5188cc",
  "20260805170044_add_aktion_kategorie": "4f33051af7f933a3",
  "20261107120000_extend_aktion_kategorie": "d2b92d6957b3f45b",
  "20261117120000_aktion_multiple_teams": "bd3eb91d3a99959c",
  "20261117224746_timestamptz": "03ca9e3eb9bcfdc3",
  "20261121120000_admins_ohne_teams": "6daa8ac7c6903975",
  "20261121162312_session_version": "ee0ed574621c8b23",
  "20261123192806_statistik_survives_aktion_delete": "a223e8ccd59bc1bd",
  "20261123230000_statistik_deleted_with_aktion": "64a0e29344de24f5",
  "20261205120000_add_kategorie_diskussion": "3c9eef7268275088",
  "20261205140000_aktion_alle_wahlkreise": "cd94c28abd41d243",
};

// Statements that delete rows or whole columns, tables or types
const DATA_LOSS = /\b(DROP\s+(TABLE|COLUMN|TYPE|SCHEMA)|TRUNCATE|DELETE\s+FROM)\b/i;
const REVIEWED = /^--\s*data loss reviewed:\s*\S/im;

function migrations(): string[] {
  return readdirSync(MIGRATIONS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function sql(name: string): string {
  return readFileSync(path.join(MIGRATIONS, name, "migration.sql"), "utf8");
}

/** The SQL without comments, so a comment can't trigger or hide a match. */
function statements(name: string): string {
  return sql(name)
    .replace(/--.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");
}

describe("migrations", () => {
  it("applied migrations are unchanged and none is missing", () => {
    const hashes = Object.fromEntries(
      migrations()
        .filter((name) => name in APPLIED)
        .map((name) => [name, createHash("sha256").update(sql(name)).digest("hex").slice(0, 16)])
    );
    expect(hashes).toEqual(APPLIED);
  });

  it("new migrations come after the applied ones", () => {
    const last = Object.keys(APPLIED).sort().at(-1) ?? "";
    for (const name of migrations().filter((n) => !(n in APPLIED))) {
      expect(name > last, `${name} sorts before ${last}`).toBe(true);
    }
  });

  it("new migrations delete no data unless reviewed", () => {
    for (const name of migrations().filter((n) => !(n in APPLIED))) {
      const loss = DATA_LOSS.exec(statements(name));
      if (loss && !REVIEWED.test(sql(name))) {
        expect.fail(`${name} contains "${loss[0]}". Rename instead, or add "-- data loss reviewed: <reason>".`);
      }
    }
  });
});
