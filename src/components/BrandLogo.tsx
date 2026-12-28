"use client";

import Image from "next/image";
import { useChapter } from "@/components/ChapterProvider";
import { themeConfig } from "@/lib/theme";

interface BrandLogoProps {
  /** onDark: header/footer, onLight: light surfaces such as the login page */
  variant: "onDark" | "onLight";
  size: number;
}

/** Logo of the active theme; renders nothing when the theme uses a wordmark. */
export default function BrandLogo({ variant, size }: BrandLogoProps) {
  const { logo } = themeConfig(useChapter().theme);
  if (!logo) return null;
  return (
    <Image src={logo[variant]} alt="Sonnenblume" width={size} height={size} className="shrink-0" />
  );
}
