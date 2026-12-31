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
