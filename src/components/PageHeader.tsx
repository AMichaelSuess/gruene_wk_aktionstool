import type { ReactNode } from "react";

interface PageHeaderProps {
  title: ReactNode;
  // Short note below the title
  description?: ReactNode;
  // Buttons/links to the right of the title, below it on mobile
  actions?: ReactNode;
}

/**
 * Title row of every page in the internal area. Wraps on narrow screens,
 * so title and buttons never get wider than the screen.
 * src/__tests__/layout/manage-page-header.test.ts makes sure all pages use it.
 */
export default function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 mb-6 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-headline text-2xl font-bold text-primary case-ui break-words">{title}</h1>
        {description && <div className="text-sm text-gray-600 mt-1">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
