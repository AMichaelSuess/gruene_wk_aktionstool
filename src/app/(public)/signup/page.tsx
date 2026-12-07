"use client";

import { useEffect, useState, useMemo, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import AnmeldeFormular, {
  BEREITS_ANGEMELDET_HINWEIS,
  fehlerText,
  type AnmeldeErgebnis,
} from "@/components/AnmeldeFormular";
import KalenderEintragen from "@/components/KalenderEintragen";
import LadeFehler from "@/components/LadeFehler";
import Button from "@/components/ui/Button";
import { ladeListe } from "@/lib/lade-liste";

interface Aktion {
  id: string;
  titel: string;
  datum: string;
  startzeit: string;
  endzeit: string;
  adresse: string;
  latitude: number | null;
  longitude: number | null;
  wahlkreis: { nummer: number; name: string } | null;
  ansprechpersonName: string;
  maxTeilnehmer: number | null;
  status: string;
  _count: { anmeldungen: number };
}

function AnmeldenPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [aktionen, setAktionen] = useState<Aktion[]>([]);
  const [loading, setLoading] = useState(true);
  const [ladeFehler, setLadeFehler] = useState(false);
  // Erhoehen laedt die Aktionen neu ("Nochmal versuchen")
  const [ladeVersuch, setLadeVersuch] = useState(0);
  const [ergebnisse, setErgebnisse] = useState<AnmeldeErgebnis[] | null>(null);

  const initialIds = useMemo(() => {
    const param = searchParams.get("actions");
    return param ? param.split(",").filter(Boolean) : [];
  }, [searchParams]);

  const [selectedIds, setSelectedIds] = useState<string[]>(initialIds);

  useEffect(() => {
    let aktuell = true;
    ladeListe<Aktion>("/api/actions?public=true")
      .then((data) => {
        if (!aktuell) return;
        setAktionen(data);
        setLadeFehler(false);
        setLoading(false);
      })
      .catch(() => {
        if (!aktuell) return;
        setLadeFehler(true);
        setLoading(false);
      });
    return () => {
      aktuell = false;
    };
  }, [ladeVersuch]);

  function handleRetry() {
    setLoading(true);
    setLadeVersuch((n) => n + 1);
  }

  const aktionTitles = useMemo(
    () => new Map(aktionen.map((a) => [a.id, a.titel])),
    [aktionen]
  );
  const aktionenById = useMemo(
    () => new Map(aktionen.map((a) => [a.id, a])),
    [aktionen]
  );

  // Ausgewaehlte Aktionen, die nicht mehr in der Liste stehen (abgesagt, vorbei),
  // fallen weg, statt als rohe ID zu erscheinen
  const verfuegbareIds = loading ? selectedIds : selectedIds.filter((id) => aktionTitles.has(id));
  const entfallen = selectedIds.length - verfuegbareIds.length;

  function removeAktion(id: string) {
    const next = verfuegbareIds.filter((sid) => sid !== id);
    if (next.length === 0) {
      router.push("/");
    } else {
      setSelectedIds(next);
    }
  }

  if (ergebnisse) {
    const angemeldet = ergebnisse.filter((r) => r.success);
    const fehlgeschlagen = ergebnisse.filter((r) => !r.success);
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white rounded-card border-ui border-line p-6 sm:p-8 shadow-ui-brand-lg">
          {angemeldet.length > 0 ? (
            <>
              <h1 className="font-headline font-bold text-primary text-2xl case-ui mb-2">
                Anmeldung erfolgreich!
              </h1>
              <p className="text-ink mt-2">
                Du erhältst in Kürze eine Bestätigungs-E-Mail.
              </p>
              <p className="text-ink mt-2">
                {BEREITS_ANGEMELDET_HINWEIS}
              </p>

              <h2 className="font-headline font-bold text-ink text-lg case-ui mt-6 mb-3">
                In den Kalender eintragen
              </h2>
              <ul className="space-y-3">
                {angemeldet.map(({ aktionId }) => {
                  const aktion = aktionenById.get(aktionId);
                  return (
                    <li key={aktionId} className="rounded-card border-ui border-line p-4">
                      <p className="font-bold text-ink">{aktion?.titel ?? "Aktion"}</p>
                      {aktion && (
                        <p className="text-ink text-sm mt-1">
                          {format(new Date(aktion.datum), "EEEE, d. MMMM yyyy", { locale: de })} ·{" "}
                          {aktion.startzeit} – {aktion.endzeit} Uhr
                        </p>
                      )}
                      <KalenderEintragen aktionId={aktionId} className="mt-3" />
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

          {fehlgeschlagen.length > 0 && (
            <div className="mt-6 rounded-card border-ui border-line p-4" role="alert">
              <p className="font-bold text-danger mb-2">
                {fehlgeschlagen.length === 1
                  ? "Für diese Aktion konnten wir dich nicht anmelden:"
                  : "Für diese Aktionen konnten wir dich nicht anmelden:"}
              </p>
              <ul className="space-y-1 text-ink">
                {fehlgeschlagen.map((r) => (
                  <li key={r.aktionId}>
                    <span className="font-bold">{aktionTitles.get(r.aktionId) ?? "Aktion"}:</span>{" "}
                    {fehlerText(r.error)}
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

      {ladeFehler ? (
        <LadeFehler onRetry={handleRetry} />
      ) : !loading && verfuegbareIds.length === 0 ? (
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
              {verfuegbareIds.length === 1
                ? "Du hast 1 Aktion ausgewählt:"
                : `Du hast ${verfuegbareIds.length} Aktionen ausgewählt:`}
            </p>
            {loading ? (
              <p className="text-sm text-gray-400">Lade Aktionen...</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {verfuegbareIds.map((id) => (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded-badge text-xs bg-primary text-white px-2.5 py-1 border-badge border-line font-bold case-ui tracking-ui"
                  >
                    {aktionTitles.get(id)}
                    <button
                      type="button"
                      onClick={() => removeAktion(id)}
                      className="ml-0.5 text-white/70 hover:text-white transition-colors focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus"
                      aria-label={`${aktionTitles.get(id)} entfernen`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            {!loading && entfallen > 0 && (
              <p className="text-sm text-ink mt-3">
                {entfallen === 1
                  ? "Eine weitere ausgewählte Aktion findet nicht mehr statt und wurde entfernt."
                  : `${entfallen} weitere ausgewählte Aktionen finden nicht mehr statt und wurden entfernt.`}
              </p>
            )}
          </div>

          {/* Registration form */}
          <AnmeldeFormular
            selectedIds={verfuegbareIds}
            onSuccess={setErgebnisse}
          />
        </>
      )}
    </div>
  );
}

export default function AnmeldenPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-64 text-gray-400">
          Lade...
        </div>
      }
    >
      <AnmeldenPageContent />
    </Suspense>
  );
}
