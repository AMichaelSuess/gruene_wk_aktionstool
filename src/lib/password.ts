// 32 characters, so every byte maps to one without bias. Without "l" and "o":
// they look like "1" and "0", which are left out as well.
const CHARACTERS = "abcdefghijkmnpqrstuvwxyz23456789";
const GROUPS = 4;
const GROUP_LENGTH = 5;

/**
 * A random password (100 bits) that can be read out or typed from a phone,
 * e.g. "k7mpq-x9rta-3hvne-w2cdf". For browser and server.
 */
export function generatePassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(GROUPS * GROUP_LENGTH));
  const characters = Array.from(bytes, (byte) => CHARACTERS[byte % CHARACTERS.length]).join("");
  return characters.match(new RegExp(`.{${GROUP_LENGTH}}`, "g"))!.join("-");
}
