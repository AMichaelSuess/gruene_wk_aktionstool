/** Every query of the limited client names its chapter; whatever could leave it is refused */
import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

const { CHAPTER_MODELS, scopeArgs } = await vi.importActual<typeof import("@/lib/chapter-db")>("@/lib/chapter-db");

const A = "0197a000-0000-7000-8000-00000000000a";
const B = "0197a000-0000-7000-8000-00000000000b";
const scoped = (operation: string, args?: unknown, model = "Action") => scopeArgs(model, operation, args, A);

it("knows every model with a chapter", () => {
  const withChapter = Prisma.dmmf.datamodel.models
    .filter((model) => model.fields.some((field) => field.name === "chapterId"))
    .map((model) => model.name)
    // Which address leads to which chapter belongs to the platform, like the chapters
    // themselves. The links from emails belong to the login, whose functions name the chapter
    .filter((name) => !["ChapterDomain", "LoginToken", "AccountToken", "PasswordToken"].includes(name));
  expect([...CHAPTER_MODELS].sort()).toEqual(withChapter.sort());
});

it("refuses an operation it does not know", () => {
  expect(() => scoped("findRaw")).toThrow("not limited to a chapter");
  expect(() => scoped("$queryRaw")).toThrow("not limited to a chapter");
});

describe("reads", () => {
  it.each(["findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany", "count", "aggregate", "groupBy", "delete", "deleteMany"])(
    "%s",
    (operation) => {
      expect(scoped(operation, { where: { id: "1", OR: [{ title: "x" }] } })).toEqual({ where: { id: "1", OR: [{ title: "x" }], chapterId: A } });
      expect(scoped(operation)).toEqual({ where: { chapterId: A } });
    }
  );
});

describe("writes", () => {
  it.each(["update", "updateMany", "updateManyAndReturn"])("%s", (operation) => {
    expect(scoped(operation, { where: { id: "1" }, data: { title: "x" } })).toEqual({ where: { id: "1", chapterId: A }, data: { title: "x" } });
    expect(() => scoped(operation, { where: { id: "1" }, data: { chapterId: B } })).toThrow("another chapter");
  });

  it("new rows", () => {
    expect(scoped("create", { data: { title: "x" } })).toEqual({ data: { title: "x", chapterId: A } });
    expect(scoped("createMany", { data: [{ title: "x" }, { title: "y" }] })).toEqual({
      data: [{ title: "x", chapterId: A }, { title: "y", chapterId: A }],
    });
    expect(scoped("upsert", { where: { id: "1" }, create: { title: "x" }, update: {} })).toEqual({
      where: { id: "1", chapterId: A },
      create: { title: "x", chapterId: A },
      update: {},
    });
  });
});

describe("refuses", () => {
  it.each([
    ["a filter for another chapter", "findMany", { where: { chapterId: B } }],
    ["a new row for another chapter", "create", { data: { chapterId: B } }],
    ["one of several new rows for another chapter", "createMany", { data: [{ chapterId: A }, { chapterId: B }] }],
    ["an upsert into another chapter", "upsert", { where: { id: "1" }, create: { chapterId: B }, update: {} }],
    ["moving a row", "upsert", { where: { id: "1" }, create: {}, update: { chapterId: B } }],
    ["connect", "update", { where: { id: "1" }, data: { district: { connect: { id: "2" } } } }],
    ["nested connect", "create", { data: { teams: { create: [{ team: { connect: { id: "2" } } }] } } }],
    ["the chapter as a relation", "update", { where: { id: "1" }, data: { chapter: { update: {} } } }],
    ["what the creator is in other chapters", "findMany", { include: { createdBy: { include: { memberships: true } } } }],
    ["a filter through the creator", "findMany", { where: { createdBy: { memberships: { some: {} } } } }],
  ])("%s", (_name, operation, args) => {
    expect(() => scoped(operation, args)).toThrow();
  });

  it("models without a chapter", () => {
    expect(() => scoped("findMany", {}, "User")).toThrow("does not belong to a chapter");
    expect(() => scoped("findMany", {}, "LoginToken")).toThrow("does not belong to a chapter");
  });
});
