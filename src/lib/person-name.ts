/**
 * An account stores first and last name separately, like a signup. The full
 * name is only ever built from them, with fullName().
 */
interface NameParts {
  firstName: string;
  /** null: some people have only one name */
  lastName: string | null;
}

/** What the app shows. Emails greet with the first name alone */
export function fullName({ firstName, lastName }: NameParts): string {
  return lastName ? `${firstName} ${lastName}` : firstName;
}

/**
 * Splits at the last space: "Anna Maria Beispiel" → "Anna Maria", "Beispiel".
 * Only a guess ("von der Leyen"), so forms ask for both names instead. For
 * BOOTSTRAP_ADMIN_NAME, which is a single value.
 */
export function splitName(name: string): NameParts {
  const trimmed = name.trim();
  const match = /^(.*\S)\s+(\S+)$/.exec(trimmed);
  return match ? { firstName: match[1], lastName: match[2] } : { firstName: trimmed, lastName: null };
}
