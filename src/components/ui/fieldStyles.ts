/**
 * Look of Input, Select and Textarea. What a person fills in is recessed, what
 * opens on a click is raised like everything that can be pressed (choiceStyles.ts).
 */
interface FieldLook {
  kind: "text" | "select";
  error: boolean;
  /** Without border and corners, inside of something that has them (ListFilter) */
  bare?: boolean;
}

const base =
  "w-full text-ink transition-all placeholder:text-gray-500 disabled:cursor-not-allowed disabled:bg-muted disabled:text-gray-600 disabled:shadow-none focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus";
const depth = { text: "shadow-well", select: "shadow-raised enabled:hover:bg-accent/30" };

export function fieldClassName({ kind, error, bare = false }: FieldLook): string {
  if (bare) return `${base} bg-transparent focus-visible:-outline-offset-3`;
  const color = error ? "border-danger bg-danger/5" : "border-line-strong bg-white enabled:hover:border-ink focus:border-ink";
  return `${base} rounded-control border-ui ${depth[kind]} ${color}`;
}
