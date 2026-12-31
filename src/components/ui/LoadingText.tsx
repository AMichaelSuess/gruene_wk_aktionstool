import type { ReactNode } from "react";

/** In place of content that is still loading */
export default function LoadingText({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-gray-600 ${className}`}>{children}</p>;
}
