import type { ReactNode } from "react";
import Card from "./Card";

interface EmptyStateProps {
  title: ReactNode;
  text?: ReactNode;
  /** What to do about it, e.g. a Button */
  action?: ReactNode;
  role?: "alert";
}

/** Stands in place of a list with nothing in it */
export default function EmptyState({ title, text, action, role }: EmptyStateProps) {
  return (
    <Card size="lg" role={role} className="text-center">
      <p className="font-headline font-bold text-lg case-ui tracking-ui">{title}</p>
      {text && <p className="mt-2 text-base text-ink">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}
