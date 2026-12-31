import type { ReactNode } from "react";

interface FieldGroupProps {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}

/** Fields that belong together under one label, e.g. a list of checkboxes. The label looks like that of an Input. */
export default function FieldGroup({ label, hint, children }: FieldGroupProps) {
  return (
    <fieldset className="w-full min-w-0">
      <legend className="mb-1 text-sm font-bold case-ui tracking-ui text-ink">{label}</legend>
      {hint && <p className="mb-2 text-sm text-gray-600">{hint}</p>}
      {children}
    </fieldset>
  );
}
