import type { Translate } from "@/i18n/messages";
import { toast } from "@/components/ui/Toaster";
import type { SavedAction } from "@/lib/api";

/**
 * Notice after saving an action whose address was not found. As a toast,
 * because the action is saved and the form is already gone. The search also
 * finds nothing while the service is down, hence the hint to try again.
 */
export function warnWithoutMapPoint(t: Translate, action: SavedAction) {
  if (action.latitude !== null && action.longitude !== null) return;
  toast.warning(t("manage.noMapPoint.title", { title: action.title }), {
    description: t("manage.noMapPoint.text", { address: action.address }),
  });
}
