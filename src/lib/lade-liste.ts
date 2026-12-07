/**
 * Laedt eine Liste aus einer API-Route. Wirft bei einer Fehlerantwort
 * (z. B. 429 bei zu vielen Anfragen) statt deren Fehlerobjekt als Liste
 * zurueckzugeben, an dem die Seite sonst beim Rendern abstuerzt.
 */
export async function ladeListe<T>(url: string): Promise<T[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) throw new Error(`${url}: keine Liste`);
  return data as T[];
}
