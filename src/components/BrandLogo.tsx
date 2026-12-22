import Image from "next/image";
import { theme } from "@/lib/theme";

interface BrandLogoProps {
  /** onDark: header/footer, onLight: light surfaces such as the login page */
  variant: "onDark" | "onLight";
  size: number;
}

/** Logo of the active theme; renders nothing when the theme uses a wordmark. */
export default function BrandLogo({ variant, size }: BrandLogoProps) {
  if (!theme.logo) return null;
  return (
    <Image src={theme.logo[variant]} alt="Sonnenblume" width={size} height={size} className="shrink-0" />
  );
}

/** Classes for the organization name: without a logo it becomes the wordmark in the accent color. */
export const wordmarkClass = theme.logo ? "" : "text-accent";
