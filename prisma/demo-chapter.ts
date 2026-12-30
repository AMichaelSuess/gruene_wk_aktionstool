/**
 * A second chapter for the seed and the E2E tests. Everything about it is invented and
 * differs from the first one: design, language, kind of districts, contact, sender. It has
 * its own team, accounts and actions, so data of one chapter in the other one is noticed.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { CONSENT_VERSIONS, consentFields } from "../src/lib/consent";

export const DEMO_CHAPTER_ID = "0197a000-0000-7000-8000-000000000900";
const TEAM_ID = "0197a000-0000-7000-8000-000000000901";

export const DEMO_SETTINGS = {
  shortName: "B90/GRÜNE Musterstadt",
  fullName: "BÜNDNIS 90/DIE GRÜNEN Musterstadt",
  legalName: "BÜNDNIS 90/DIE GRÜNEN Kreisverband Musterstadt",
  responsibleBody: "Kreisvorstand BÜNDNIS 90/DIE GRÜNEN Musterstadt",
  subtitle: "Wahlkampfteam",
  senderName: "Wahlkampfteam Musterstadt",
  contactEmail: "info@musterstadt.example",
  websiteUrl: "www.musterstadt.example",
  imprintUrl: "https://www.musterstadt.example/imprint",
  addressStreet: "Musterstraße 1",
  addressPostalCode: "12345",
  addressCity: "Musterstadt",
  geocodingCity: "Musterstadt",
  mapLatitude: 50.98,
  mapLongitude: 11.03,
  mapZoom: 12,
  supervisoryAuthorityName: "Datenschutzaufsicht Musterland",
  supervisoryAuthorityStreet: "Amtsweg 2",
  supervisoryAuthorityPostalCode: "12346",
  supervisoryAuthorityCity: "Musterstadt",
  supervisoryAuthorityPhone: "01234 5678",
  supervisoryAuthorityEmail: "mail@authority.example",
  supervisoryAuthorityUrl: "https://www.authority.example",
  dpoName: "Datenschutz Muster GmbH",
  dpoStreet: "Prüfweg 3",
  dpoPostalCode: "12347",
  dpoCity: "Musterstadt",
  dpoEmail: "privacy@musterstadt.example",
  teamNames: "Euer Team Musterstadt",
  theme: "EMERALD",
  defaultLanguage: "EN",
  districtType: "CITY_DISTRICT",
  showDistrictNumbers: false,
  privacyPolicyDate: new Date("2026-12-01T00:00:00Z"),
} satisfies Prisma.ChapterUncheckedUpdateInput;

export const DEMO_ACCOUNTS = {
  admin: { email: "admin@musterstadt.example", password: "admin1234" },
  expert: { email: "expert@musterstadt.example", password: "expert1234" },
};

export const DEMO_ACTIONS = {
  infoStand: { id: "0197a000-0000-7000-8000-000000000911", title: "Infostand Marktplatz Musterstadt" },
  flyering: { id: "0197a000-0000-7000-8000-000000000912", title: "Flyer verteilen in der Musterstädter Nordstadt" },
};

/** Creates what is missing; running it again changes nothing. `hash` turns a password into what is stored. */
export async function createDemoChapter(prisma: PrismaClient, hostname: string, hash: (password: string) => Promise<string>) {
  const chapterId = DEMO_CHAPTER_ID;
  if (await prisma.chapter.findUnique({ where: { id: chapterId } })) return;

  await prisma.$transaction(async (tx) => {
    await tx.chapter.create({
      data: {
        id: chapterId,
        status: "LIVE",
        ...DEMO_SETTINGS,
        domains: { create: { hostname, isPrimary: true } },
      },
    });
    const [north, south] = await Promise.all(
      ["Nordstadt", "Südstadt"].map((name, i) => tx.district.create({ data: { chapterId, number: i + 1, name } }))
    );
    await tx.team.create({ data: { id: TEAM_ID, chapterId, name: "Team Nordstadt", districtId: north.id } });

    const consent = consentFields(CONSENT_VERSIONS.de);
    const { admin, expert } = DEMO_ACCOUNTS;
    await tx.user.create({
      data: { email: admin.email, password: await hash(admin.password), firstName: "Ada", lastName: "Musterstadt", ...consent, memberships: { create: { chapterId, role: "ADMIN" } } },
    });
    const { id: createdById } = await tx.user.create({
      data: {
        email: expert.email,
        password: await hash(expert.password),
        firstName: "Emil",
        lastName: "Musterstadt",
        ...consent,
        memberships: { create: { chapterId, role: "EXPERT", teams: { create: { teamId: TEAM_ID } } } },
      },
    });

    // In two and three weeks, so there is something to sign up for
    const inDays = (days: number) => new Date(new Date().setUTCHours(0, 0, 0, 0) + days * 24 * 60 * 60 * 1000);
    const shared = {
      chapterId,
      startTime: "10:00",
      endTime: "12:00",
      latitude: 50.98,
      longitude: 11.03,
      contactName: "Mika Muster",
      contactEmail: "mika@musterstadt.example",
      contactPhone: "01234 1111",
      createdById,
    };
    const { infoStand, flyering } = DEMO_ACTIONS;
    await tx.action.create({
      data: { ...shared, ...infoStand, date: inDays(14), address: "Marktplatz 1", districtId: south.id, category: "INFO_STAND", teams: { create: { teamId: TEAM_ID } } },
    });
    await tx.action.create({
      data: { ...shared, ...flyering, date: inDays(21), address: "Nordstraße 5", districtId: north.id, category: "FLYERING", teams: { create: { teamId: TEAM_ID } } },
    });
  });
}
