"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/i18n/navigation";
import { useSession } from "next-auth/react";
import { formatDate } from "@/lib/dates";
import SignupForm, {
  AccountOffer,
  AlreadySignedUpNotice,
  FailureText,
  type SignupOutcome,
} from "@/components/SignupForm";
import AddToCalendar from "@/components/AddToCalendar";
import LoadError from "@/components/LoadError";
import { loadList } from "@/lib/load-list";
import { readJson, type Me, type PublicActionListItem } from "@/lib/api";
import LoadingText from "@/components/ui/LoadingText";
import ButtonLink from "@/components/ui/ButtonLink";
import Card from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import Notice from "@/components/ui/Notice";
import Tag from "@/components/ui/Tag";
import TextLink from "@/components/ui/TextLink";

type Action = PublicActionListItem;

/** The own account, to fill in the form: undefined while loading, null if not logged in */
function useAccount(): Me | null | undefined {
  const { status } = useSession();
  const [account, setAccount] = useState<Me | null>();

  useEffect(() => {
    if (status !== "authenticated") return;
    let current = true;
    fetch("/api/me")
      .then((res) => (res.ok ? readJson<Me>(res) : null))
      // Without the details the form still works, just empty
      .catch(() => null)
      .then((me) => {
        if (current) setAccount(me);
      });
    return () => {
      current = false;
    };
  }, [status]);

  return status === "unauthenticated" ? null : account;
}

function SignupPageContent() {
  const locale = useLocale();
  const t = useTranslations("public.signup");
  const form = useTranslations("signupForm");
  const common = useTranslations("common");
  const searchParams = useSearchParams();
  const router = useRouter();

  const [actions, setActions] = useState<Action[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  // Incrementing reloads the actions ("Nochmal versuchen")
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [results, setResults] = useState<SignupOutcome[] | null>(null);
  const [notRemembered, setNotRemembered] = useState(false);
  const account = useAccount();

  const initialIds = useMemo(() => {
    const param = searchParams.get("actions");
    return param ? param.split(",").filter(Boolean) : [];
  }, [searchParams]);

  const [selectedIds, setSelectedIds] = useState<string[]>(initialIds);

  useEffect(() => {
    let current = true;
    loadList<Action>("/api/actions?public=true")
      .then((data) => {
        if (!current) return;
        setActions(data);
        setLoadError(false);
        setLoading(false);
      })
      .catch(() => {
        if (!current) return;
        setLoadError(true);
        setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [loadAttempt]);

  function handleRetry() {
    setLoading(true);
    setLoadAttempt((n) => n + 1);
  }

  const actionTitles = useMemo(
    () => new Map(actions.map((a) => [a.id, a.title])),
    [actions]
  );
  const actionsById = useMemo(
    () => new Map(actions.map((a) => [a.id, a])),
    [actions]
  );

  // Selected actions that are no longer in the list (cancelled, past) are
  // dropped instead of showing up as a raw ID
  const availableIds = loading ? selectedIds : selectedIds.filter((id) => actionTitles.has(id));
  const dropped = selectedIds.length - availableIds.length;

  function removeAction(id: string) {
    const next = availableIds.filter((sid) => sid !== id);
    if (next.length === 0) {
      router.push("/");
    } else {
      setSelectedIds(next);
    }
  }

  if (results) {
    const signedUp = results.filter((r) => r.success);
    const failed = results.filter((r) => !r.success);
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <Card size="lg" elevation="brand">
          {signedUp.length > 0 ? (
            <>
              <h1 className="font-headline font-bold text-primary text-2xl case-ui mb-2">
                {form("success")}
              </h1>
              <p className="text-ink mt-2">
                {t("confirmationComing")}
              </p>
              <AlreadySignedUpNotice />
              {!account && <AccountOffer />}

              <h2 className="font-headline font-bold text-ink text-lg case-ui mt-6 mb-3">
                {t("calendar")}
              </h2>
              <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {signedUp.map(({ actionId }) => {
                  const action = actionsById.get(actionId);
                  return (
                    <li key={actionId} className="rounded-card border-ui border-line p-4">
                      <p className="font-bold text-ink">{action?.title ?? t("action")}</p>
                      {action && (
                        <p className="text-ink text-sm mt-1">
                          {formatDate(locale, action.date, "weekdayAndDate")} ·{" "}
                          {common("timeRange", { start: action.startTime, end: action.endTime })}
                        </p>
                      )}
                      <AddToCalendar actionId={actionId} className="mt-3" />
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <h1 className="font-headline font-bold text-danger text-2xl case-ui mb-2">
              {form("notPossible")}
            </h1>
          )}

          {failed.length > 0 && (
            <Notice variant="danger" role="alert" title={t("failedFor", { count: failed.length })} className="mt-6">
              <ul className="space-y-1 text-base">
                {failed.map((r) => (
                  <li key={r.actionId}>
                    <span className="font-bold">{actionTitles.get(r.actionId) ?? t("action")}:</span>{" "}
                    <FailureText code={r.code} />
                  </li>
                ))}
              </ul>
            </Notice>
          )}

          {notRemembered && (
            <p role="alert" className="mt-6 text-ink">
              {t.rich("notRemembered", {
                account: (text) => (
                  <TextLink href="/manage/account">
                    {text}
                  </TextLink>
                ),
              })}
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
            <TextLink href="/" strong>
              {t("back")}
            </TextLink>
            {account && (
              <TextLink href="/manage/my-signups" strong>
                {t("seeMySignups")}
              </TextLink>
            )}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      {/* Back link */}
      <TextLink href="/" className="inline-block mb-6 text-sm">{t("back")}</TextLink>

      <h1 className="font-headline text-2xl md:text-3xl font-bold text-primary case-ui mb-6">
        {form("title")}
      </h1>

      {loadError ? (
        <LoadError onRetry={handleRetry} />
      ) : !loading && availableIds.length === 0 ? (
        <EmptyState
          title={selectedIds.length === 0 ? t("noneSelected") : t("selectedOver", { count: selectedIds.length })}
          action={<ButtonLink href="/" >{t("toOverview")}</ButtonLink>}
        />
      ) : (
        // On wide screens the selected actions are beside the form
        <div className="grid grid-cols-1 lg:grid-cols-3 items-start gap-6">
          {/* Selected actions summary */}
          <Card size="sm">
            <p className="text-sm font-bold case-ui tracking-ui text-ink mb-3">
              {t("selected", { count: availableIds.length })}
            </p>
            {loading ? (
              <LoadingText>{t("loadingActions")}</LoadingText>
            ) : (
              <div className="flex flex-wrap gap-2">
                {availableIds.map((id) => (
                  <Tag
                    key={id}
                    onRemove={() => removeAction(id)}
                    removeLabel={t("remove", { title: actionTitles.get(id) ?? "" })}
                  >
                    {actionTitles.get(id)}
                  </Tag>
                ))}
              </div>
            )}
            {!loading && dropped > 0 && (
              <p className="text-sm text-ink mt-3">
                {t("dropped", { count: dropped })}
              </p>
            )}
          </Card>

          {/* Registration form */}
          <div className="lg:col-span-2">
            {account === undefined ? (
              <LoadingText>{t("loadingForm")}</LoadingText>
            ) : (
              <SignupForm
                selectedIds={availableIds}
                onSuccess={(outcomes, failedToRemember) => {
                  setResults(outcomes);
                  setNotRemembered(failedToRemember);
                }}
                account={account ?? undefined}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SignupPage() {
  const common = useTranslations("common");
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-64 text-gray-400">
          {common("loadingDots")}
        </div>
      }
    >
      <SignupPageContent />
    </Suspense>
  );
}
