import type { ReactNode } from "react";

interface TableProps {
  /** The TableHeading of each column */
  head: ReactNode;
  /** TableRow with plain <td> */
  children: ReactNode;
  /** In a Card, which already has a border */
  embedded?: boolean;
  /** For many columns: small text; scrolls sideways on narrow screens */
  compact?: boolean;
  className?: string;
}

/** Show a list as cards instead where a table gets too wide: every page has to fit a phone. */
export default function Table({ head, children, embedded = false, compact = false, className = "" }: TableProps) {
  return (
    <div className={`overflow-x-auto ${embedded ? "" : "rounded-card border-ui border-line shadow-ui"} ${className}`}>
      <table className={`w-full ${compact ? "min-w-[600px] text-sm [&_:is(th,td)]:p-2" : "[&_:is(th,td)]:px-4 [&_:is(th,td)]:py-3"}`}>
        <thead className="bg-muted border-b-ui border-line">
          <tr>{head}</tr>
        </thead>
        <tbody className="divide-y-ui divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export function TableHeading({ align = "left", children }: { align?: "left" | "right"; children: ReactNode }) {
  return (
    <th className={`text-sm font-bold text-ink case-ui tracking-ui ${align === "right" ? "text-right" : "text-left"}`}>{children}</th>
  );
}

const toneStyles = { default: "bg-white hover:bg-muted/50", success: "bg-success/10", danger: "bg-danger/10" };

export function TableRow({ tone = "default", children }: { tone?: keyof typeof toneStyles; children: ReactNode }) {
  return <tr className={toneStyles[tone]}>{children}</tr>;
}
