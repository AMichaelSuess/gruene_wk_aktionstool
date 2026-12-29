/**
 * A new database for every run of the isolation test, next to DATABASE_URL. It is
 * removed at the end; no database that existed before is changed.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import type { TestProject } from "vitest/node";
import { createPrismaClient } from "@/lib/prisma-client";

declare module "vitest" {
  export interface ProvidedContext {
    database: { name: string; url: string };
  }
}

export default async function setup({ provide }: TestProject) {
  if (existsSync(".env")) process.loadEnvFile(".env");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing in .env");
  const name = `isolation_${randomBytes(6).toString("hex")}`;
  const url = Object.assign(new URL(process.env.DATABASE_URL), { pathname: name }).toString();

  const server = createPrismaClient();
  // Fails if there is one with this name
  await server.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  // Nothing in it has to survive a crash
  await server.$executeRawUnsafe(`ALTER DATABASE "${name}" SET synchronous_commit = off`);
  const remove = async () => {
    await server.$executeRawUnsafe(`DROP DATABASE "${name}"`);
    await server.$disconnect();
  };
  try {
    execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
  } catch (error) {
    await remove();
    throw error;
  }
  provide("database", { name, url });
  // The test processes start with these variables, so they never learn the real
  // address: src/lib/db.ts connects as soon as anything imports it
  process.env.DATABASE_URL = url;
  return remove;
}
