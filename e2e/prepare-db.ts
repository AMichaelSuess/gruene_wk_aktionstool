/**
 * Resets the E2E database before the server starts: all migrations, the
 * regular seed (users, teams, Wahlkreise, the second chapter), the E2E actions and
 * the volunteers from fixtures.ts.
 *
 * Runs as the first step of the Playwright webServer command.
 */
import { execSync } from "child_process";
import { rmSync } from "fs";
import net from "net";
import type { Prisma } from "@prisma/client";
import { e2eEnv, E2E_DATABASE_URL, E2E_DIST_DIR, E2E_PORT } from "./env";
import { BERLIN_MITTE_DISTRICTS, BERLIN_MITTE_SETTINGS } from "../src/__tests__/chapter-fixtures";
import { FIRST_CHAPTER_ID, importFirstHostname } from "../src/lib/first-chapter";
import { CONSENT_VERSIONS, consentFields } from "../src/lib/consent";
import { createPrismaClient } from "../src/lib/prisma-client";
import { ACTIONS, TEAM_MITTE_ID, VOLUNTEER, VOLUNTEER_NOT_ASKED } from "./fixtures";
import { as } from "./people";

const env = { ...process.env, ...e2eEnv };

/** Another run may be using the database: stop before wiping it. Listening fails at once, connecting can hang (WSL). */
async function assertPortIsFree() {
  await new Promise<void>((resolve, reject) => {
    const server = net.createServer();
    server.once("error", (error) =>
      reject(new Error(`Port ${E2E_PORT} is in use, probably by another E2E run`, { cause: error })),
    );
    server.listen(E2E_PORT, () => server.close(() => resolve()));
  });
}

function resetDatabase() {
  // Prisma refuses `migrate reset` when an AI agent runs it, unless this
  // variable holds the user's consent. Given only here: env.ts has already
  // made sure the target is a database whose name ends in "_e2e".
  execSync("npx prisma migrate reset --force", {
    env: {
      ...env,
      PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION: "Reset of the throwaway E2E test database (name ends in _e2e)",
    },
    stdio: "inherit",
  });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "inherit" });
}

const prisma = createPrismaClient(E2E_DATABASE_URL);

/**
 * Date (UTC midnight) of the E2E actions: day 14 is the Monday of the week
 * after next, day 20 its Sunday. Keeping all of them in one calendar week
 * makes the statistics per week the same on every weekday, which the golden
 * masters (e2e/golden.spec.ts) rely on.
 */
function inDays(days: number): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  const daysSinceMonday = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - daysSinceMonday + days);
  return d;
}

async function main() {
  await assertPortIsFree();
  // A build keeps resized images of earlier ones, which would hide that a logo is missing
  rmSync(`${E2E_DIST_DIR}/cache/images`, { recursive: true, force: true });
  resetDatabase();

  // Instead of what the server would fill in: the golden masters are recorded with Berlin-Mitte
  await prisma.chapter.update({ where: { id: FIRST_CHAPTER_ID }, data: { ...BERLIN_MITTE_SETTINGS, status: "LIVE" } });
  await prisma.district.deleteMany({ where: { chapterId: FIRST_CHAPTER_ID, number: { gt: BERLIN_MITTE_DISTRICTS.length } } });
  for (const { number, name } of BERLIN_MITTE_DISTRICTS) {
    await prisma.district.update({ where: { chapterId_number: { chapterId: FIRST_CHAPTER_ID, number } }, data: { name } });
  }
  const address = await importFirstHostname(prisma, e2eEnv);
  if (address.problems.length > 0) throw new Error(address.problems.join());

  const expert = await prisma.user.findUniqueOrThrow({ where: { email: "expert@gruene-mitte.de" } });
  const district = await prisma.district.findFirstOrThrow({ where: { chapterId: FIRST_CHAPTER_ID }, orderBy: { number: "asc" } });

  const basis = (days: number) => ({
    chapterId: FIRST_CHAPTER_ID,
    date: inDays(days),
    startTime: "10:00",
    endTime: "12:00",
    address: "Alexanderplatz 1",
    latitude: 52.5219,
    longitude: 13.4132,
    districtId: district.id,
    contactName: "Erna Kontakt",
    contactEmail: "contact@e2e.test",
    contactPhone: "030 1234567",
    maxParticipants: 10,
    createdById: expert.id,
    teams: { create: [{ teamId: TEAM_MITTE_ID }] },
  }) satisfies Partial<Prisma.ActionUncheckedCreateInput>;

  const { publicAction, unsubscribeAction, editAction, deleteSignup, cancelAction, deleteAction, fullAction } = ACTIONS;

  await prisma.action.create({ data: { ...basis(14), id: publicAction.id, title: publicAction.title, description: publicAction.description, category: "INFO_STAND" } });
  await prisma.action.create({
    data: {
      ...basis(15),
      id: unsubscribeAction.id,
      title: unsubscribeAction.title,
      category: "CANVASSING",
      signups: {
        create: [{ firstName: "Abmelde", lastName: "Person", phone: "0170 1111111", ...unsubscribeAction.signup }],
      },
    },
  });
  await prisma.action.create({ data: { ...basis(16), id: editAction.id, title: editAction.title, category: "FLYERING" } });
  await prisma.action.create({
    data: {
      ...basis(17),
      id: deleteSignup.id,
      title: deleteSignup.title,
      category: "POSTERING",
      signups: { create: [{ phone: "0170 2222222", ...deleteSignup.signup }] },
    },
  });
  await prisma.action.create({ data: { ...basis(18), id: cancelAction.id, title: cancelAction.title, category: "INFO_STAND" } });
  await prisma.action.create({ data: { ...basis(19), id: deleteAction.id, title: deleteAction.title } });
  await prisma.action.create({
    data: {
      ...basis(20),
      id: fullAction.id,
      title: fullAction.title,
      category: "CANVASSING",
      maxParticipants: 1,
      signups: { create: [{ phone: "0170 4444444", ...fullAction.signup }] },
    },
  });

  await prisma.user.create({ data: { ...VOLUNTEER, ...as("VOLUNTEER"), ...consentFields(CONSENT_VERSIONS.de) } });
  await prisma.user.create({ data: { ...VOLUNTEER_NOT_ASKED, ...as("VOLUNTEER") } });

  console.log("Created the E2E actions and volunteers");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
