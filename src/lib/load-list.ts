/**
 * Loads a list from an API route. Throws on an error response (e.g. 429
 * for too many requests) instead of returning its error object as a list,
 * which would otherwise crash the page while rendering.
 */
export async function loadList<T>(url: string): Promise<T[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) throw new Error(`${url}: not a list`);
  return data as T[];
}
