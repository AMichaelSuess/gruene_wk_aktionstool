/**
 * Visual theme of the app.
 *
 * The settings of the chapter select the theme, while the app runs:
 *   - "brutalist" (default) – Soft Brutalism in the Green party CI
 *   - "emerald"             – design of the Leipzig OBM campaign 2027
 *
 * Colors, fonts, borders, radii and shadows of the UI are defined as
 * CSS variables in src/app/globals.css (selector :root[data-theme="…"]).
 * Only what CSS can't cover lives here: logo, decorative graphics and the
 * colors of the email templates (email clients don't know CSS variables).
 */

import { EMERALD_TEXTS, type ThemeTexts } from "@/lib/theme-texts";

export const THEME_NAMES = ["brutalist", "emerald"] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

export interface EmailTheme {
  fontFamily: string;
  ink: string;
  canvas: string;
  /** CSS values for border: outer frame, header bottom edge, cards, badges, dividers */
  containerBorder: string;
  headerBorder: string;
  cardBorder: string;
  badgeBorder: string;
  dividerBorder: string;
  headerBg: string;
  headerText: string;
  headerSubtitle: string;
  primary: string;
  primaryText: string;
  warning: string;
  warningText: string;
  danger: string;
  dangerText: string;
  /** Bar at the top of emails outside production: its color per environment, its text */
  development: string;
  staging: string;
  environmentText: string;
  /** Subtle surface, e.g. behind the old value in change emails */
  muted: string;
  footerBg: string;
  footerText: string;
  footerLink: string;
  /** CSS value for text-transform of headings, labels and buttons */
  textTransform: "uppercase" | "none";
  radius: string;
  buttonRadius: string;
  /** box-shadow for cards; "none" for none */
  cardShadow: string;
  buttonShadow: string;
}

/**
 * Campaign hero of the home page (see CampaignHero). All measurements in
 * pixels of the photo: the arrow grid continues the arrows in the photo and
 * must therefore match the photo.
 */
export interface HeroConfig {
  /** Title and text in every language the theme is translated to */
  texts: ThemeTexts;
  /** Photo at the right edge (from 1024 px width); null = arrows only */
  photo: string | null;
  width: number;
  height: number;
  /** 45° arrows: spacing, horizontal band width, tip of the center line */
  arrowPeriod: number;
  arrowBandWidth: number;
  arrowTipX: number;
  arrowTipY: number;
}

export interface ThemeConfig {
  name: ThemeName;
  /**
   * Logo images for dark (header) and light surfaces (login). null = instead
   * of an image, the organization name is set as a wordmark.
   */
  logo: { onDark: string; onLight: string } | null;
  /** Campaign hero, replaces the header on the home page; null = none */
  hero: HeroConfig | null;
  /** Colors for custom map markers; null = Leaflet's default markers */
  mapMarker: { fill: string; stroke: string; dot: string } | null;
  email: EmailTheme;
}

const brutalist: ThemeConfig = {
  name: "brutalist",
  logo: { onDark: "/logo_white.png", onLight: "/logo_green.png" },
  hero: null,
  mapMarker: null,
  email: {
    fontFamily: "Arial, sans-serif",
    ink: "#000000",
    canvas: "#FFFFFF",
    containerBorder: "3px solid #000000",
    headerBorder: "3px solid #000000",
    cardBorder: "2px solid #000000",
    badgeBorder: "1px solid #000000",
    dividerBorder: "3px solid #000000",
    headerBg: "#005538",
    headerText: "#FFFFFF",
    headerSubtitle: "#FFF17A",
    primary: "#005538",
    primaryText: "#FFFFFF",
    warning: "#FFF17A",
    warningText: "#000000",
    danger: "#E6007E",
    dangerText: "#FFFFFF",
    development: "#FFD600",
    staging: "#E67E22",
    environmentText: "#000000",
    muted: "#F5F1E9",
    footerBg: "#000000",
    footerText: "#FFFFFF",
    footerLink: "#FFF17A",
    textTransform: "uppercase",
    radius: "0",
    buttonRadius: "0",
    cardShadow: "4px 4px 0 #000000",
    buttonShadow: "3px 3px 0 #000000",
  },
};

const emerald: ThemeConfig = {
  name: "emerald",
  logo: null,
  // Crop of the campaign's website header (candidate campaign manual),
  // grid measured from the yellow-green arrows in the photo
  hero: {
    texts: EMERALD_TEXTS,
    photo: "/themes/emerald/hero.jpg",
    width: 640,
    height: 328,
    arrowPeriod: 262,
    arrowBandWidth: 124,
    arrowTipX: 124.5,
    arrowTipY: 143.5,
  },
  mapMarker: { fill: "#003C40", stroke: "#002D2D", dot: "#C8DA20" },
  email: {
    fontFamily: "Archivo, Arial, sans-serif",
    ink: "#002D2D",
    canvas: "#FFFFFF",
    containerBorder: "1px solid #C9D7D6",
    headerBorder: "none",
    cardBorder: "1px solid #C9D7D6",
    badgeBorder: "none",
    dividerBorder: "1px solid #C9D7D6",
    headerBg: "#002D2D",
    headerText: "#FFFFFF",
    headerSubtitle: "#C8DA20",
    primary: "#003C40",
    primaryText: "#FFFFFF",
    warning: "#C8DA20",
    warningText: "#002D2D",
    danger: "#B4004E",
    dangerText: "#FFFFFF",
    development: "#FFD600",
    staging: "#E67E22",
    environmentText: "#000000",
    muted: "#E8F0EF",
    footerBg: "#003C40",
    footerText: "#FFFFFF",
    footerLink: "#FFD2E8",
    textTransform: "none",
    radius: "12px",
    buttonRadius: "9999px",
    cardShadow: "none",
    buttonShadow: "none",
  },
};

const THEMES: Record<ThemeName, ThemeConfig> = { brutalist, emerald };

export function themeConfig(name: ThemeName): ThemeConfig {
  return THEMES[name];
}

/** Classes for the organization name: without a logo it becomes the wordmark in the accent color. */
export function wordmarkClass(theme: ThemeConfig): string {
  return theme.logo ? "" : "text-accent";
}
