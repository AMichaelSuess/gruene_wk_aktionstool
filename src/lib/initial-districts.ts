/**
 * Districts for a new database, from DISTRICTS_JSON:
 * [{"number": 1, "name": "Mitte"}, …]. Only prisma/bootstrap.ts and the seed
 * use them; afterwards the database counts.
 */
export interface InitialDistrict {
  number: number;
  name: string;
}

/** null if the variable is not set; throws if it can't be used */
export function initialDistricts(env: Record<string, string | undefined>): InitialDistrict[] | null {
  // The German name and key are from before the rename to English
  const json = env.DISTRICTS_JSON?.trim() || env["WAHLKREISE_JSON"]?.trim();
  if (!json) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error("DISTRICTS_JSON is not valid JSON");
  }
  const districts = Array.isArray(parsed) ? parsed.map(readDistrict) : [];
  if (districts.length === 0 || new Set(districts.map((dist) => dist.number)).size !== districts.length) {
    throw new Error("DISTRICTS_JSON must be a list of districts with different numbers");
  }
  return districts;
}

function readDistrict(entry: unknown): InitialDistrict {
  const { number, "nummer": formerNumber, name } = (entry ?? {}) as Record<string, unknown>;
  const value = number ?? formerNumber;
  if (typeof value !== "number" || !Number.isInteger(value) || typeof name !== "string" || !name.trim()) {
    throw new Error('Every district in DISTRICTS_JSON needs a whole "number" and a "name"');
  }
  return { number: value, name: name.trim() };
}
