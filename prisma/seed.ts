import { PrismaClient, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { districtConfig } from "../src/lib/district-config";

const prisma = new PrismaClient();

async function main() {
  // Wahlkreise (aus district-config)
  const wahlkreise = districtConfig.wahlkreise;

  const createdWahlkreise = [];
  for (const wk of wahlkreise) {
    const created = await prisma.district.upsert({
      where: { number: wk.number },
      update: { name: wk.name },
      create: wk,
    });
    createdWahlkreise.push(created);
  }

  console.log(`${createdWahlkreise.length} Wahlkreise angelegt`);

  // Team
  const team = await prisma.team.upsert({
    where: { id: "seed-team-1" },
    update: {},
    create: {
      id: "seed-team-1",
      name: "Team Mitte",
      districtId: createdWahlkreise[0].id,
    },
  });

  const bezirksTeam = await prisma.team.upsert({
    where: { id: "seed-team-bezirk" },
    update: {},
    create: {
      id: "seed-team-bezirk",
      name: "Bezirksteam BVV",
      districtId: null,
    },
  });

  console.log(`Teams angelegt: ${team.name}, ${bezirksTeam.name}`);

  // Admin user
  const hashedPassword = await bcrypt.hash("admin1234", 12);
  const admin = await prisma.user.upsert({
    where: { email: "admin@gruene-mitte.de" },
    update: {},
    create: {
      email: "admin@gruene-mitte.de",
      password: hashedPassword,
      name: "Admin",
      role: "ADMIN",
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
      name: "Expert Testperson",
      role: "EXPERT",
    },
  });

  // Assign expert to team via UserTeam
  await prisma.userTeam.upsert({
    where: { userId_teamId: { userId: expert.id, teamId: team.id } },
    update: {},
    create: { userId: expert.id, teamId: team.id },
  });

  console.log(`User angelegt: ${admin.email} (Admin), ${expert.email} (Expert)`);

  // Test-Aktionen
  const aktionen = [
    {
      title: "Infostand Alexanderplatz",
      date: new Date("2026-04-15"),
      startTime: "10:00",
      endTime: "13:00",
      address: "Alexanderplatz 1, 10178 Berlin",
      latitude: 52.5219,
      longitude: 13.4132,
      districtId: createdWahlkreise[0].id,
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
      districtId: createdWahlkreise[1].id,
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
      districtId: createdWahlkreise[3].id,
      contactName: "Max Mustermann",
      contactEmail: "max@gruene-mitte.de",
      contactPhone: "030 1234567",
      maxParticipants: 5,
      category: "OTHER" as const,
      createdById: expert.id,
      teams: { create: [{ teamId: team.id }] },
    },
  ] satisfies Prisma.ActionUncheckedCreateInput[];

  for (const aktion of aktionen) {
    await prisma.action.create({ data: aktion });
  }

  console.log(`${aktionen.length} Test-Aktionen angelegt`);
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
