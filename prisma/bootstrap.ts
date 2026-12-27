/**
 * One-time initial setup of a production database.
 *
 * Creates the districts (from DISTRICTS_JSON or district-config), one team per
 * district ("Team <Name>") and an admin account, without the demo data from
 * seed.ts. Running it more than once is harmless: districts are updated by
 * number, a team is only created for districts without a team, an existing
 * account is not changed.
 *
 * Required environment variables:
 *   BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD (min. 12 characters),
 *   BOOTSTRAP_ADMIN_NAME (optional, default "Admin")
 *
 * Local:     npx tsx prisma/bootstrap.ts
 * Container: node dist/bootstrap.js
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { districtConfig } from "../src/lib/district-config";
import { splitName } from "../src/lib/person-name";

const prisma = new PrismaClient();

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

  // district-config silently falls back to the Berlin-Mitte defaults on invalid
  // JSON; here we want to abort instead.
  const districtsJson = process.env.DISTRICTS_JSON || process.env.WAHLKREISE_JSON;
  if (districtsJson) {
    try {
      JSON.parse(districtsJson);
    } catch {
      fail("DISTRICTS_JSON is not valid JSON");
    }
  } else {
    console.warn("WARNING: DISTRICTS_JSON is not set, using the Berlin-Mitte defaults");
  }

  for (const dist of districtConfig.districts) {
    const district = await prisma.district.upsert({
      where: { number: dist.number },
      update: { name: dist.name },
      create: dist,
    });
    console.log(`District ${dist.number}: ${dist.name}`);

    // One team per district. Existing teams (renamed ones too) stay unchanged.
    const team = await prisma.team.findFirst({ where: { districtId: district.id } });
    if (team) {
      console.log(`  Team vorhanden: ${team.name}`);
    } else {
      const created = await prisma.team.create({
        data: { name: `Team ${dist.name}`, districtId: district.id },
      });
      console.log(`  Team created: ${created.name}`);
    }
  }

  const configured = new Set(districtConfig.districts.map((dist) => dist.number));
  const extra = await prisma.district.findMany({
    where: { number: { notIn: [...configured] } },
  });
  for (const dist of extra) {
    console.warn(`WARNING: district ${dist.number} (${dist.name}) is not configured, but is kept`);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Account ${email} already exists (role ${existing.role}), left unchanged`);
  } else {
    await prisma.user.create({
      data: {
        email,
        ...splitName(name),
        password: await bcrypt.hash(password, 12),
        role: "ADMIN",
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
