import { useTranslations } from "next-intl";
import Badge from "@/components/ui/Badge";
import type { PlatformChapter } from "@/lib/api";

const VARIANT = { DRAFT: "warning", LIVE: "success", ARCHIVED: "default" } as const;

export default function StatusBadge({ status }: Pick<PlatformChapter, "status">) {
  const t = useTranslations();
  return <Badge variant={VARIANT[status]}>{t(`manage.platform.status.${status}`)}</Badge>;
}
