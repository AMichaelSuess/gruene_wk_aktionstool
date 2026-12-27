import type { ReactNode } from "react";

/** Why a form could not be sent, above its submit button. Errors of a single field: `error` of Input, Select, Textarea. */
export default function FormError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm font-bold text-danger">
      {children}
    </p>
  );
}
