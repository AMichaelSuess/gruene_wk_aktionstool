/**
 * One-time initial setup of a production database.
 *
 * Creates the districts (from DISTRICTS_JSON), one team per
 * district ("Team <Name>") and an admin account, without the demo data from
 * seed.ts. Running it more than once is harmless: districts are updated by
 * number, a team is only created for districts without a team, an existing
 * account is not changed.
 *
 * Required environment variables:
 *   DISTRICTS_JSON, e.g. [{"number": 1, "name": "Mitte"}, …]
 *   BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD (min. 12 characters),
 *   BOOTSTRAP_ADMIN_NAME (optional, default "Admin")
 *
 * Local:     npm run db:bootstrap
 * Container: node dist/bootstrap.js
 */
import bcrypt from "bcryptjs";
import { FIRST_CHAPTER_ID } from "../src/lib/chapter-import";
import { initialDistricts } from "../src/lib/initial-districts";
import { splitName } from "../src/lib/person-name";
import { createPrismaClient } from "../src/lib/prisma-client";

const prisma = createPrismaClient();
const chapterId = FIRST_CHAPTER_ID;

function fail(message: string): never {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || "Admin";

  if (!email || !password) {
    fail("BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must be set");
  }
  if (password.length < 12) {
    fail("BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters long");
  }

  const districts = initialDistricts(process.env) ?? fail("DISTRICTS_JSON must be set");

  for (const dist of districts) {
    const district = await prisma.district.upsert({
      where: { chapterId_number: { chapterId, number: dist.number } },
      update: { name: dist.name },
      create: { chapterId, ...dist },
    });
    console.log(`District ${dist.number}: ${dist.name}`);

    // One team per district. Existing teams (renamed ones too) stay unchanged.
    const team = await prisma.team.findFirst({ where: { chapterId, districtId: district.id } });
    if (team) {
      console.log(`  Team vorhanden: ${team.name}`);
    } else {
      const created = await prisma.team.create({
        data: { chapterId, name: `Team ${dist.name}`, districtId: district.id },
      });
      console.log(`  Team created: ${created.name}`);
    }
  }

  const configured = new Set(districts.map((dist) => dist.number));
  const extra = await prisma.district.findMany({
    where: { chapterId, number: { notIn: [...configured] } },
  });
  for (const dist of extra) {
    console.warn(`WARNING: district ${dist.number} (${dist.name}) is not configured, but is kept`);
  }

  const existing = await prisma.user.findUnique({ where: { email }, include: { memberships: { where: { chapterId } } } });
  if (existing) {
    console.log(`Account ${email} already exists (role ${existing.memberships.at(0)?.role ?? "none in this chapter"}), left unchanged`);
  } else {
    await prisma.user.create({
      data: {
        email,
        ...splitName(name),
        password: await bcrypt.hash(password, 12),
        memberships: { create: { chapterId, role: "ADMIN" } },
        // Someone has to be able to change the settings of the chapter. Further ones only with prisma/platform-admin.ts
        platformAdmin: (await prisma.user.count({ where: { platformAdmin: true } })) === 0,
      },
    });
    console.log(`Admin account ${email} created`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
