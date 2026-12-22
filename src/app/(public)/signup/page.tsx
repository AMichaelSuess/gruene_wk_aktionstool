"use client";

import { useEffect, useState, useMemo, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import SignupForm, {
  ALREADY_SIGNED_UP_NOTICE,
  errorText,
  type SignupOutcome,
} from "@/components/AnmeldeFormular";
import AddToCalendar from "@/components/KalenderEintragen";
import LoadError from "@/components/LadeFehler";
import Button from "@/components/ui/Button";
import { loadList } from "@/lib/lade-liste";
import type { PublicActionListItem } from "@/lib/api";

type Action = PublicActionListItem;

function SignupPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [actions, setActions] = useState<Action[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  // Erhoehen laedt die Aktionen neu ("Nochmal versuchen")
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [results, setResults] = useState<SignupOutcome[] | null>(null);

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

  // Ausgewaehlte Aktionen, die nicht mehr in der Liste stehen (abgesagt, vorbei),
  // fallen weg, statt als rohe ID zu erscheinen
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
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white rounded-card border-ui border-line p-6 sm:p-8 shadow-ui-brand-lg">
          {signedUp.length > 0 ? (
            <>
              <h1 className="font-headline font-bold text-primary text-2xl case-ui mb-2">
                Anmeldung erfolgreich!
              </h1>
              <p className="text-ink mt-2">
                Du erhältst in Kürze eine Bestätigungs-E-Mail.
              </p>
              <p className="text-ink mt-2">
                {ALREADY_SIGNED_UP_NOTICE}
              </p>

              <h2 className="font-headline font-bold text-ink text-lg case-ui mt-6 mb-3">
                In den Kalender eintragen
              </h2>
              <ul className="space-y-3">
                {signedUp.map(({ actionId }) => {
                  const action = actionsById.get(actionId);
                  return (
                    <li key={actionId} className="rounded-card border-ui border-line p-4">
                      <p className="font-bold text-ink">{action?.title ?? "Aktion"}</p>
                      {action && (
                        <p className="text-ink text-sm mt-1">
                          {format(new Date(action.date), "EEEE, d. MMMM yyyy", { locale: de })} ·{" "}
                          {action.startTime} – {action.endTime} Uhr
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
              Anmeldung nicht möglich
            </h1>
          )}

          {failed.length > 0 && (
            <div className="mt-6 rounded-card border-ui border-line p-4" role="alert">
              <p className="font-bold text-danger mb-2">
                {failed.length === 1
                  ? "Für diese Aktion konnten wir dich nicht anmelden:"
                  : "Für diese Aktionen konnten wir dich nicht anmelden:"}
              </p>
              <ul className="space-y-1 text-ink">
                {failed.map((r) => (
                  <li key={r.actionId}>
                    <span className="font-bold">{actionTitles.get(r.actionId) ?? "Aktion"}:</span>{" "}
                    {errorText(r.error)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <Link
            href="/"
            className="mt-6 inline-block text-primary hover:underline font-bold"
          >
            ← Zurück zur Aktionsübersicht
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6">
      {/* Back link */}
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-sm text-primary hover:underline font-medium mb-6"
      >
        ← Zurück zur Aktionsübersicht
      </Link>

      <h1 className="font-headline text-2xl md:text-3xl font-bold text-primary case-ui mb-6">
        Anmeldung
      </h1>

      {loadError ? (
        <LoadError onRetry={handleRetry} />
      ) : !loading && availableIds.length === 0 ? (
        <div className="bg-white rounded-card border-ui border-line p-8 text-center shadow-ui">
          <p className="font-headline font-bold text-lg case-ui tracking-ui">
            {selectedIds.length === 0
              ? "Du hast noch keine Aktion ausgewählt."
              : selectedIds.length === 1
                ? "Die ausgewählte Aktion findet nicht mehr statt."
                : "Die ausgewählten Aktionen finden nicht mehr statt."}
          </p>
          <Link href="/" className="inline-block mt-4">
            <Button>Zur Aktionsübersicht</Button>
          </Link>
        </div>
      ) : (
        <>
          {/* Selected actions summary */}
          <div className="rounded-card border-ui border-line p-4 mb-6 shadow-ui">
            <p className="text-sm font-bold case-ui tracking-ui text-ink mb-3">
              {availableIds.length === 1
                ? "Du hast 1 Aktion ausgewählt:"
                : `Du hast ${availableIds.length} Aktionen ausgewählt:`}
            </p>
            {loading ? (
              <p className="text-sm text-gray-400">Lade Aktionen...</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {availableIds.map((id) => (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded-badge text-xs bg-primary text-white px-2.5 py-1 border-badge border-line font-bold case-ui tracking-ui"
                  >
                    {actionTitles.get(id)}
                    <button
                      type="button"
                      onClick={() => removeAction(id)}
                      className="ml-0.5 text-white/70 hover:text-white transition-colors focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus"
                      aria-label={`${actionTitles.get(id)} entfernen`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            {!loading && dropped > 0 && (
              <p className="text-sm text-ink mt-3">
                {dropped === 1
                  ? "Eine weitere ausgewählte Aktion findet nicht mehr statt und wurde entfernt."
                  : `${dropped} weitere ausgewählte Aktionen finden nicht mehr statt und wurden entfernt.`}
              </p>
            )}
          </div>

          {/* Registration form */}
          <SignupForm
            selectedIds={availableIds}
            onSuccess={setResults}
          />
        </>
      )}
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-64 text-gray-400">
          Lade...
        </div>
      }
    >
      <SignupPageContent />
    </Suspense>
  );
}
