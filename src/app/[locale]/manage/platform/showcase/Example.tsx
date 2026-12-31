import type { ReactNode } from "react";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";

/** One component of the library: its name, when to use it, and the real thing */
export default function Example({ title, use, children }: { title: string; use: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <p className="mt-1 text-sm text-gray-600">{use}</p>
      </CardHeader>
      <div className="space-y-4">{children}</div>
    </Card>
  );
}

/** Variants next to each other */
export function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>;
}
