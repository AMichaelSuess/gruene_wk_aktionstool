// Public pages show the contact person only as initials ("Michael Schultze" → "M.S.").
// Emails and the internal area keep the full name.
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  const words = parts.length === 1 ? parts : [parts[0], parts[parts.length - 1]];
  return words.map((w) => `${Array.from(w)[0].toLocaleUpperCase("de-DE")}.`).join("");
}
