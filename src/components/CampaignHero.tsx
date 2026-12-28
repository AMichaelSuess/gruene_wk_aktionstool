"use client";

import { useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import { useChapter } from "@/components/ChapterProvider";
import HeaderRow, { type HeaderLink } from "@/components/HeaderRow";
import type { HeroConfig } from "@/lib/theme";

// Grid reaches far enough to the left for very wide screens
const VIEW_LEFT = -4000;

/**
 * Campaign header of the home page (Leipzig OBM campaign): emerald with
 * arrows in the lighter emerald shade, wordmark and menu on top, the photo
 * with yellow-green arrows bleeding off the right edge. According to the
 * campaign manual, yellow-green is only meant for arrows on photos. The arrow
 * grid from the theme configuration continues the arrows in the photo seamlessly.
 */
export default function CampaignHero({ hero, link }: { hero: HeroConfig; link?: HeaderLink }) {
  const t = useTranslations("common");
  const { heroTitle, heroText } = useChapter();
  const { photo, width, height, arrowPeriod, arrowTipX, arrowTipY } = hero;
  const stroke = hero.arrowBandWidth / Math.SQRT2;
  const arrowsLeftOfPhoto = Math.ceil(-VIEW_LEFT / arrowPeriod) + 1;
  const arrowTips = Array.from(
    { length: arrowsLeftOfPhoto + Math.ceil(width / arrowPeriod) + 1 },
    (_, i) => arrowTipX + arrowPeriod * (i - arrowsLeftOfPhoto),
  );

  // Width of the photo on the right edge: header height (h-64 = 16rem) at the photo's aspect ratio
  const photoWidth = photo ? `${((16 * width) / height).toFixed(3)}rem` : "0rem";

  return (
    <header
      className="relative overflow-hidden bg-primary text-white focus-chrome"
      style={{ "--hero-photo-w": photoWidth } as CSSProperties}
    >
      {/* The height of the header sets the scale; the photo sits on the right edge */}
      <svg
        aria-hidden="true"
        className="absolute inset-0 h-full w-full"
        viewBox={`${VIEW_LEFT} 0 ${width - VIEW_LEFT} ${height}`}
        preserveAspectRatio="xMaxYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        {arrowTips.map((x) => (
          <path
            key={x}
            d={`M${x - 2 * height} ${arrowTipY - 2 * height} L${x} ${arrowTipY} L${x - 2 * height} ${arrowTipY + 2 * height}`}
            fill="none"
            strokeWidth={stroke}
            strokeLinejoin="miter"
            className="stroke-primary-hover"
          />
        ))}
        {photo && (
          <image
            href={photo}
            x="0"
            y="0"
            width={width}
            height={height}
            preserveAspectRatio="xMidYMid slice"
            className="hidden lg:inline"
          />
        )}
      </svg>

      <div className="relative max-w-7xl mx-auto px-4 sm:h-64 flex flex-col">
        {/* On large screens the row ends 2rem before the photo, so the menu sits at the
            right edge of the green area. The photo hangs on the window edge, the container is
            centered: only the part of the photo that reaches into the container is subtracted.
            Fixed height h-16 like the other headers, so the wordmark doesn't jump on page change. */}
        <HeaderRow
          className="h-16 shrink-0 flex items-center justify-between gap-8 lg:mr-[max(0px,calc(var(--hero-photo-w)_+_1rem_-_max(0px,(100vw_-_80rem)_/_2)))]"
          brandHref="/"
          nameClass="font-headline font-bold text-lg"
          subtitle={<span className="hidden sm:inline text-sm text-white/70 ml-2">{t("campaignActions")}</span>}
          link={link}
        />
        <div className="flex-1 pt-4 pb-8 flex flex-col justify-center gap-3 lg:max-w-[calc(100%-32rem)]">
          <p className="font-headline font-black text-3xl md:text-5xl leading-none">{heroTitle}</p>
          {heroText && <p className="text-base md:text-lg max-w-xl">{heroText}</p>}
        </div>
      </div>
    </header>
  );
}
