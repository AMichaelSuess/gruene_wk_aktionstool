import type { ButtonHTMLAttributes } from "react";

/** A button that looks like a link, for a minor action next to a title, e.g. resetting filters */
export default function TextButton({ className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`shrink-0 text-xs font-bold case-ui tracking-ui text-ink underline underline-offset-2 cursor-pointer hover:text-primary hover:decoration-2 focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus ${className}`}
      {...props}
    />
  );
}
