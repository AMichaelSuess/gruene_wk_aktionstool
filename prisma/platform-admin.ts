/**
 * Makes someone a platform admin, who manages all chapters (/manage/platform) and is an admin of
 * every one of them, takes that away again, or changes their address. Only possible with access
 * to the server, never in the app. All other platform admins get an email about it.
 *
 * Local:     npm run db:platform-admin -- <email> [--remove [--delete-account] | --new-address <email>]
 * Container: node dist/platform-admin.js <email> [--remove [--delete-account] | --new-address <email>]
 */
import { parseArgs } from "node:util";
import { z } from "zod";
import { prisma } from "../src/lib/db";
import { addPlatformAdmin, changePlatformAdminAddress, NotPossible, removePlatformAdmin } from "../src/lib/platform-admins";

const USAGE = "Usage: platform-admin <email> [--remove [--delete-account] | --new-address <email>]";
const addressSchema = z.string().trim().toLowerCase().pipe(z.email());

function readArguments() {
  try {
    const { values, positionals } = parseArgs({
      options: { remove: { type: "boolean" }, "delete-account": { type: "boolean" }, "new-address": { type: "string" } },
      allowPositionals: true,
    });
    const { remove = false, "delete-account": mayDelete = false, "new-address": newAddress } = values;
    if (positionals.length !== 1 || (remove && newAddress !== undefined) || (mayDelete && !remove)) throw new Error();
    return { email: addressSchema.parse(positionals[0]), remove, mayDelete, newAddress: newAddress === undefined ? null : addressSchema.parse(newAddress) };
  } catch {
    throw new NotPossible(USAGE);
  }
}

async function main() {
  const { email, remove, mayDelete, newAddress } = readArguments();
  const told = ({ sent, of }: { sent: number; of: number }) => console.log(`Emails to the other platform admins: ${sent} of ${of} sent.`);
  if (newAddress) {
    const result = await changePlatformAdminAddress(email, newAddress);
    console.log(`${email} is now ${newAddress} and has to log in again.`);
    return told(result);
  }
  if (remove) {
    const result = await removePlatformAdmin(email, mayDelete);
    console.log(`${email} is no longer a platform admin${result.deleted ? ", and the account is deleted" : ""}.`);
    return told(result);
  }
  const result = await addPlatformAdmin(email);
  console.log(`${email} is now a platform admin. The menu shows it within 5 minutes or after the next login.`);
  told(result);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof NotPossible ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
