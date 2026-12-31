import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Space inside: sm for entries of a list, lg for a page that is one card, none for a list that fills the card */
  size?: "none" | "sm" | "md" | "lg";
  /** raised: login, brand: results on public pages */
  elevation?: "default" | "raised" | "brand";
  /** For a card that can be clicked as a whole */
  interactive?: boolean;
  selected?: boolean;
}

const sizeStyles = { none: "overflow-hidden", sm: "p-4", md: "p-4 md:p-6", lg: "p-6 sm:p-8" };
const elevationStyles = { default: "shadow-ui", raised: "shadow-ui-lg", brand: "shadow-ui-brand-lg" };

export default function Card({
  children,
  size = "md",
  elevation = "default",
  interactive = false,
  selected = false,
  className = "",
  ...props
}: CardProps) {
  const look = selected
    ? "border-primary bg-accent/20 shadow-ui-selected"
    : `border-line bg-white ${elevationStyles[elevation]} ${interactive ? "hover:border-line-strong hover:shadow-ui-sm hover:press-sm" : ""}`;
  return (
    <div
      className={`rounded-card border-ui ${look} ${interactive ? "cursor-pointer transition-all" : ""} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mb-4 ${className}`}>{children}</div>;
}

export function CardTitle({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <h3 className={`font-headline font-bold text-lg case-ui tracking-ui text-primary ${className}`}>
      {children}
    </h3>
  );
}
