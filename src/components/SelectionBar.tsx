"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import { useRouter } from "@/i18n/navigation";
import { useToastLift } from "@/components/ui/Toaster";
import ShareLinkButton from "@/components/ShareLinkButton";

interface SelectionBarProps {
  selectedIds: string[];
  actionTitles: Map<string, string>;
}

export default function SelectionBar({ selectedIds, actionTitles }: SelectionBarProps) {
  const t = useTranslations("public.selection");
  const router = useRouter();
  // Messages (e.g. "Link kopiert") appear above the bar
  const barRef = useRef<HTMLDivElement>(null);
  useToastLift(barRef, selectedIds.length > 0);

  function handleSignUp() {
    router.push(`/signup?actions=${selectedIds.join(",")}`);
  }

  return (
    <div
      ref={barRef}
      className={`fixed bottom-0 left-0 right-0 bg-bar focus-bar border-t-ui-thick border-line shadow-ui-up z-50 transition-transform duration-300 ${
        selectedIds.length > 0 ? "translate-y-0" : "translate-y-full"
      }`}
      aria-hidden={selectedIds.length === 0}
    >
      <div className="max-w-7xl mx-auto px-4 py-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* Counter + chips */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-headline font-bold text-bar-ink case-ui text-xl leading-tight">
              {t("count", { count: selectedIds.length })}
            </span>
            <div className="flex flex-wrap gap-1.5 mt-0.5">
              {selectedIds.map((id) => (
                <span
                  key={id}
                  className="rounded-badge text-xs bg-primary text-white px-2 py-1 font-bold case-ui tracking-ui border-badge border-line"
                >
                  {actionTitles.get(id) || id}
                </span>
              ))}
            </div>
          </div>

          {/* Share and sign up: stacked on phones, sign up on top */}
          <div className="flex flex-col-reverse sm:flex-row gap-2 shrink-0">
            <ShareLinkButton
              actionIds={selectedIds}
              title={selectedIds.map((id) => actionTitles.get(id)).filter((t): t is string => !!t)}
              className="w-full sm:w-auto"
            />
            <button
              onClick={handleSignUp}
              className="w-full sm:w-auto shrink-0 rounded-button bg-cta text-cta-ink hover:bg-cta-hover font-headline font-bold case-ui text-base px-6 py-3 border-ui border-line shadow-ui hover:shadow-ui-sm hover:press-sm active:shadow-none active:press transition-all focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus"
            >
              {t("signUp")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
