import type { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { FIRST_CHAPTER_ID } from "../src/lib/chapter-import";
import { CONSENT_VERSIONS, consentFields } from "../src/lib/consent";
import { initialDistricts } from "../src/lib/initial-districts";
import { createPrismaClient } from "../src/lib/prisma-client";
import { createDemoChapter, DEMO_ACCOUNTS } from "./demo-chapter";

const prisma = createPrismaClient();
const chapterId = FIRST_CHAPTER_ID;
// Fixed, so that running it again finds them
const TEAM_ID = "0197a000-0000-7000-8000-000000000101";
const DISTRICT_TEAM_ID = "0197a000-0000-7000-8000-000000000102";

// Real districts of Berlin-Mitte, for a database without DISTRICTS_JSON
const DEMO_DISTRICTS = [
  { number: 1, name: "Charité, Oranienburger Tor, Zionskirchplatz" },
  { number: 2, name: "Alexanderplatz, Engelbecken, Leipziger Platz" },
  { number: 3, name: "Südliches Moabit, Hansaviertel, Großer Tiergarten" },
  { number: 4, name: "Nördliches Moabit, Westhafen" },
  { number: 5, name: "Schillerpark, Rehberge" },
  { number: 6, name: "Soldiner Straße, an der Panke entlang" },
  { number: 7, name: "Humboldthain, Nettelbeckplatz" },
];

async function main() {
  const districts = initialDistricts(process.env) ?? DEMO_DISTRICTS;

  const createdDistricts = [];
  for (const dist of districts) {
    const created = await prisma.district.upsert({
      where: { chapterId_number: { chapterId, number: dist.number } },
      update: { name: dist.name },
      create: { chapterId, ...dist },
    });
    createdDistricts.push(created);
  }

  console.log(`Created ${createdDistricts.length} districts`);

  // Team
  const team = await prisma.team.upsert({
    where: { id: TEAM_ID },
    update: {},
    create: {
      id: TEAM_ID,
      chapterId,
      name: "Team Mitte",
      districtId: createdDistricts[0].id,
    },
  });

  const localTeam = await prisma.team.upsert({
    where: { id: DISTRICT_TEAM_ID },
    update: {},
    create: {
      id: DISTRICT_TEAM_ID,
      chapterId,
      name: "Bezirksteam BVV",
      districtId: null,
    },
  });

  console.log(`Created teams: ${team.name}, ${localTeam.name}`);

  // Admin user
  const hashedPassword = await bcrypt.hash("admin1234", 12);
  const admin = await prisma.user.upsert({
    where: { email: "admin@gruene-mitte.de" },
    update: {},
    create: {
      email: "admin@gruene-mitte.de",
      password: hashedPassword,
      firstName: "Admin",
      memberships: { create: { chapterId, role: "ADMIN" } },
      ...consentFields(CONSENT_VERSIONS.de),
    },
  });

  // Expert user
  const expertPassword = await bcrypt.hash("expert1234", 12);
  const expert = await prisma.user.upsert({
    where: { email: "expert@gruene-mitte.de" },
    update: {},
    create: {
      email: "expert@gruene-mitte.de",
      password: expertPassword,
      firstName: "Expert",
      lastName: "Testperson",
      memberships: { create: { chapterId, role: "EXPERT" } },
      ...consentFields(CONSENT_VERSIONS.de),
    },
  });

  // Assign expert to team via UserTeam
  await prisma.userTeam.upsert({
    where: { userId_teamId: { userId: expert.id, teamId: team.id } },
    update: {},
    create: { chapterId, userId: expert.id, teamId: team.id },
  });

  console.log(`Created users: ${admin.email} (admin), ${expert.email} (expert)`);

  // Test actions
  const actions = [
    {
      title: "Infostand Alexanderplatz",
      date: new Date("2026-04-15"),
      startTime: "10:00",
      endTime: "13:00",
      address: "Alexanderplatz 1, 10178 Berlin",
      latitude: 52.5219,
      longitude: 13.4132,
      districtId: createdDistricts[0].id,
      contactName: "Max Mustermann",
      contactEmail: "max@gruene-mitte.de",
      contactPhone: "030 1234567",
      maxParticipants: 8,
      category: "OTHER" as const,
      createdById: expert.id,
      teams: { create: [{ teamId: team.id }] },
    },
    {
      title: "Haustürwahlkampf Moabit",
      date: new Date("2026-04-18"),
      startTime: "15:00",
      endTime: "18:00",
      address: "Turmstraße 75, 10551 Berlin",
      latitude: 52.5264,
      longitude: 13.3432,
      districtId: createdDistricts[1].id,
      contactName: "Erika Musterfrau",
      contactEmail: "erika@gruene-mitte.de",
      contactPhone: "030 7654321",
      maxParticipants: null,
      category: "CANVASSING" as const,
      createdById: expert.id,
      teams: { create: [{ teamId: team.id }] },
    },
    {
      title: "Plakate kleben Wedding",
      date: new Date("2026-04-20"),
      startTime: "09:00",
      endTime: "12:00",
      address: "Müllerstraße 56, 13349 Berlin",
      latitude: 52.5497,
      longitude: 13.3594,
      districtId: createdDistricts[3].id,
      contactName: "Max Mustermann",
      contactEmail: "max@gruene-mitte.de",
      contactPhone: "030 1234567",
      maxParticipants: 5,
      category: "OTHER" as const,
      createdById: expert.id,
      teams: { create: [{ teamId: team.id }] },
    },
  ] satisfies Omit<Prisma.ActionUncheckedCreateInput, "chapterId">[];

  for (const action of actions) {
    await prisma.action.create({ data: { chapterId, ...action } });
  }

  console.log(`Created ${actions.length} test actions`);

  // Next to the first chapter: http://localhost:3200 → http://musterstadt.localhost:3200
  const port = URL.parse(process.env.NEXTAUTH_URL ?? "")?.port || "3200";
  const hostname = `musterstadt.localhost:${port}`;
  await createDemoChapter(prisma, hostname, (password) => bcrypt.hash(password, 12));
  console.log(`Second chapter: http://${hostname}, ${DEMO_ACCOUNTS.admin.email} (admin), ${DEMO_ACCOUNTS.expert.email} (expert)`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
