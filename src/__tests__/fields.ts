/**
 * Field names for negative assertions, typed against the full type.
 *
 * `expect(data).not.toHaveProperty("ansprechpersonEmail")` keeps passing
 * after the field is renamed, because then no object has it. With
 * `field<ActionDetail>("ansprechpersonEmail")` the old name is a compile
 * error instead.
 */
export function field<T>(name: keyof T & string): string {
  return name;
}

/** Several field names of `T`, see {@link field}. */
export function fields<T>(...names: (keyof T & string)[]): string[] {
  return names;
}
