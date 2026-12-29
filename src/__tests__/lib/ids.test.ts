/** IDs from before the UUIDs keep working, and an ID that is none matches nothing */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { currentId, isUuid, legacyUuid, withCurrentIds, withValidIds } from "@/lib/ids";

const OLD = "cmh8x2k3f0000v5l8abcd1234";
const NEW = "fea070bd-1d96-88dc-a541-7c1592925392";
const NO_ID = "00000000-0000-0000-0000-000000000000";

describe("legacyUuid", () => {
  it("is a valid UUID of version 8 and always the same", () => {
    expect(legacyUuid(OLD)).toBe(NEW);
    expect(legacyUuid(OLD)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(isUuid(legacyUuid("seed-team-1"))).toBe(true);
  });

  it("uses the formula of the migration", () => {
    const sql = readFileSync("prisma/migrations/20261229100000_uuids/migration.sql", "utf8");
    expect(sql).toContain("substr(h, 1, 12) || '8' || substr(h, 14, 3) || 'a' || substr(h, 18, 15)");
  });

  it("only translates old IDs", () => {
    expect(currentId(OLD)).toBe(NEW);
    expect(currentId(NEW)).toBe(NEW);
    expect(currentId("cancel")).toBe("cancel");
  });
});

describe("withCurrentIds", () => {
  const translated = (address: string) => withCurrentIds(new URL(address, "http://localhost"));

  it.each([
    [`/de/embed/actions/${OLD}`, `/de/embed/actions/${NEW}`],
    [`/api/actions/${OLD}/calendar/google?locale=en`, `/api/actions/${NEW}/calendar/google?locale=en`],
    [`/en/manage/actions/${OLD}/signups`, `/en/manage/actions/${NEW}/signups`],
    [`/signup?actions=${OLD}`, `/signup?actions=${NEW}`],
    [`/?from=2027-01-01&actions=${OLD}%2C${NEW}`, `/?from=2027-01-01&actions=${NEW}%2C${NEW}`],
  ])("%s", (address, expected) => {
    expect(translated(address)).toBe(expected);
  });

  it.each([`/de/embed/actions/${NEW}`, "/de/manage/actions/new", `/signup?actions=${NEW}`, "/api/actions/export", "/?category=FLYERING"])(
    "leaves %s alone",
    (address) => {
      expect(translated(address)).toBeNull();
    }
  );

  it("never leads to another website", () => {
    expect(translated(`//evil.example/actions/${OLD}`)).toBe(`/actions/${NEW}`);
  });
});

describe("withValidIds", () => {
  it("replaces what is no UUID, at any depth", () => {
    expect(
      withValidIds({ where: { id: "abc", OR: [{ teams: { some: { teamId: { in: ["x", NEW] } } } }], title: "abc", legacyId: "abc" } })
    ).toEqual({ where: { id: NO_ID, OR: [{ teams: { some: { teamId: { in: [NO_ID, NEW] } } } }], title: "abc", legacyId: "abc" } });
  });

  it("leaves data, dates and null alone", () => {
    const date = new Date();
    const args = { where: { date: { gte: date }, districtId: null }, data: { districtId: "abc" } };
    expect(withValidIds(args)).toEqual(args);
    expect(withValidIds(args).where.date.gte).toBe(date);
    expect(withValidIds(undefined)).toBeUndefined();
  });
});
