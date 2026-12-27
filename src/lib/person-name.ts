/**
 * `User.name` is what the app shows, first and last name fill in the signup
 * form. Whoever writes one of them writes all three, with one of the helpers
 * here, so they never say different things.
 */
interface NameParts {
  firstName: string;
  lastName: string | null;
}

/** Splits at the last space: "Anna Maria Beispiel" → "Anna Maria", "Beispiel" */
export function splitName(name: string): NameParts {
  const trimmed = name.trim();
  const match = /^(.*\S)\s+(\S+)$/.exec(trimmed);
  return match ? { firstName: match[1], lastName: match[2] } : { firstName: trimmed, lastName: null };
}

/** From one field: "Konto anlegen" and the user administration */
export function nameFields(name: string) {
  return { name: name.trim(), ...splitName(name) };
}

/** From two fields: "Mein Konto" */
export function fullNameFields({ firstName, lastName }: { firstName: string; lastName?: string | null }) {
  return { name: [firstName, lastName].filter(Boolean).join(" "), firstName, lastName: lastName || null };
}
