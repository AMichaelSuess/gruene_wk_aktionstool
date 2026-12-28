import { useTranslations } from "next-intl";
import type { TestEnvironment } from "@/lib/environment";

const COLORS: Record<TestEnvironment, string> = { development: "bg-development", staging: "bg-staging" };

/**
 * Bar at the top of every page outside production: yellow in development,
 * orange on staging. Its height is --env-bar (globals.css): sticky headers sit
 * below it by that offset.
 */
export default function EnvironmentBar({ environment }: { environment: TestEnvironment }) {
  const t = useTranslations("common.environment");
  return (
    <div
      role="note"
      className={`sticky top-0 z-50 h-(--env-bar) ${COLORS[environment]} text-environment-ink px-4 text-center text-xs font-bold leading-(--env-bar) truncate`}
    >
      {t(environment)}
    </div>
  );
}
