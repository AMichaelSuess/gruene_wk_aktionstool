"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import LoadError from "@/components/LoadError";
import PageHeader from "@/components/PageHeader";
import Badge from "@/components/ui/Badge";
import Button, { buttonClassName } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { toast } from "@/components/ui/Toaster";
import type { MySignup } from "@/lib/api";
import { loadList } from "@/lib/load-list";
import EditSignupDialog from "./EditSignupDialog";
import UnsubscribeDialog from "./UnsubscribeDialog";

type OpenDialog = { kind: "edit" | "unsubscribe"; signup: MySignup };

function SignupCard({ signup, onOpen }: { signup: MySignup; onOpen: (dialog: OpenDialog) => void }) {
  const { action } = signup;
  const status = useTranslations("enums.actionStatus");
  const common = useTranslations("common");
  const t = useTranslations("manage");
  const cancelled = action.status === "CANCELLED";
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 font-headline text-lg font-bold text-ink break-words">{action.title}</h3>
        {cancelled && <Badge variant="danger">{status("CANCELLED")}</Badge>}
        {action.status === "CHANGED" && <Badge variant="warning">{status("CHANGED")}</Badge>}
      </div>
      <p className="mt-1 text-ink">
        <strong>{format(new Date(action.date), "EEEE, d. MMMM yyyy", { locale: de })}</strong>
        <br />
        {common("timeRange", { start: action.startTime, end: action.endTime })}
      </p>
      <p className="mt-1 text-ink break-words">{action.address}</p>
      {cancelled && <p className="mt-2 font-bold text-danger">{t("mySignups.notTakingPlace")}</p>}
      {action.description && (
        <p className="mt-3 text-sm text-ink whitespace-pre-line break-words">{action.description}</p>
      )}

      <dl className="mt-4 grid grid-cols-1 gap-4 border-t-ui border-line pt-4 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="font-bold text-ink">{t("contactPerson")}</dt>
          <dd className="text-ink wrap-anywhere">
            {action.contactName}
            <br />
            {action.contactPhone}
            <br />
            {action.contactEmail}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="font-bold text-ink">{t("mySignups.yourDetails")}</dt>
          <dd className="text-ink wrap-anywhere">
            {signup.firstName} {signup.lastName}
            {signup.phone && (
              <>
                <br />
                {t("mySignups.phone", { phone: signup.phone })}
              </>
            )}
            {signup.signalName && (
              <>
                <br />
                {t("mySignups.signal", { name: signup.signalName })}
              </>
            )}
          </dd>
        </div>
      </dl>

      {!signup.started && !cancelled && (
        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpen({ kind: "edit", signup })}>
            {t("mySignups.edit")}
          </Button>
          {/* Not just "Abmelden": that is the logout in the menu */}
          <Button type="button" variant="outline" size="sm" onClick={() => onOpen({ kind: "unsubscribe", signup })}>
            {t("mySignups.unsubscribe")}
          </Button>
        </div>
      )}
    </Card>
  );
}

export default function MySignupsPage() {
  const t = useTranslations("manage");
  // null while loading
  const [signups, setSignups] = useState<MySignup[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  // Incrementing reloads the list
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);

  useEffect(() => {
    let current = true;
    loadList<MySignup>("/api/me/signups")
      .then((data) => {
        if (!current) return;
        setSignups(data);
        setLoadError(false);
      })
      .catch(() => {
        if (current) setLoadError(true);
      });
    return () => {
      current = false;
    };
  }, [loadAttempt]);

  function handleDone(message: string) {
    setDialog(null);
    toast.success(message);
    setLoadAttempt((n) => n + 1);
  }

  const upcoming = signups?.filter((s) => !s.started) ?? [];
  const past = signups?.filter((s) => s.started) ?? [];

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={t("mySignups.title")}
        description={t("mySignups.description")}
        actions={
          <Link href="/" className={buttonClassName()}>
            {t("mySignups.more")}
          </Link>
        }
      />

      {loadError ? (
        <LoadError onRetry={() => setLoadAttempt((n) => n + 1)} />
      ) : !signups ? (
        <p className="text-gray-500">{t("loadingSignups")}</p>
      ) : (
        <div className="space-y-8">
          {upcoming.length === 0 ? (
            <Card>
              <p className="text-ink">{t("mySignups.none")}</p>
            </Card>
          ) : (
            <div className="space-y-4">
              {upcoming.map((signup) => (
                <SignupCard key={signup.id} signup={signup} onOpen={setDialog} />
              ))}
            </div>
          )}
          {past.length > 0 && (
            <section>
              <h2 className="font-headline text-xl font-bold text-primary case-ui">{t("mySignups.past")}</h2>
              <p className="mb-4 mt-1 text-sm text-gray-600">
                {t("mySignups.pastHint")}
              </p>
              <div className="space-y-4">
                {past.map((signup) => (
                  <SignupCard key={signup.id} signup={signup} onOpen={setDialog} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {dialog?.kind === "edit" && (
        <EditSignupDialog
          signup={dialog.signup}
          hasOthers={upcoming.length > 1}
          onClose={() => setDialog(null)}
          onDone={handleDone}
        />
      )}
      {dialog?.kind === "unsubscribe" && (
        <UnsubscribeDialog signup={dialog.signup} onClose={() => setDialog(null)} onDone={handleDone} />
      )}
    </div>
  );
}
