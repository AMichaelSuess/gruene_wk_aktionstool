/**
 * Einmalige Grundeinrichtung einer Produktions-Datenbank.
 *
 * Legt die Wahlkreise (aus WAHLKREISE_JSON bzw. district-config), je Wahlkreis
 * ein Team ("Team <Name>") und einen Admin-Account an – ohne die Demo-Daten aus
 * seed.ts. Mehrfaches Ausführen ist unschädlich: Wahlkreise werden per Nummer
 * aktualisiert, ein Team wird nur für Wahlkreise ohne Team angelegt, ein bereits
 * vorhandener Account wird nicht verändert.
 *
 * Benötigte Umgebungsvariablen:
 *   BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD (min. 12 Zeichen),
 *   BOOTSTRAP_ADMIN_NAME (optional, Default "Admin")
 *
 * Lokal:     npx tsx prisma/bootstrap.ts
 * Container: node dist/bootstrap.js
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { districtConfig } from "../src/lib/district-config";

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

  // district-config fällt bei ungültigem JSON still auf die Berlin-Mitte-Defaults
  // zurück – hier soll stattdessen abgebrochen werden.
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

    // Ein Team pro Wahlkreis. Vorhandene Teams (auch umbenannte) bleiben unverändert.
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
        name,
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
