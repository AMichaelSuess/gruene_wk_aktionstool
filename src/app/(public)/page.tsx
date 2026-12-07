"use client";

import { useEffect, useRef, useState, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import FilterBar, { LEERE_FILTER, type FilterState } from "@/components/FilterBar";
import AktionCard from "@/components/AktionCard";
import SelectionBar from "@/components/SelectionBar";
import Button from "@/components/ui/Button";
import LadeFehler from "@/components/LadeFehler";
import { ladeListe } from "@/lib/lade-liste";
import { buildFilterParams, parseFilterParams } from "@/lib/filter-params";

const AktionMap = dynamic(() => import("@/components/AktionMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[500px] md:h-[600px] bg-gray-100 rounded-card border-ui border-line flex items-center justify-center text-ink font-bold case-ui tracking-ui">
      Karte wird geladen...
    </div>
  ),
});

interface Aktion {
  id: string;
  titel: string;
  beschreibung: string | null;
  datum: string;
  startzeit: string;
  endzeit: string;
  adresse: string;
  latitude: number | null;
  longitude: number | null;
  wahlkreis: { nummer: number; name: string } | null;
  kategorie: string;
  ansprechpersonName: string;
  maxTeilnehmer: number | null;
  status: string;
  _count: { anmeldungen: number };
}

function AktionenPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [aktionen, setAktionen] = useState<Aktion[]>([]);
  const [wahlkreise, setWahlkreise] = useState<{ nummer: number; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [ladeFehler, setLadeFehler] = useState(false);
  // Erhoehen laedt die Liste neu ("Nochmal versuchen")
  const [ladeVersuch, setLadeVersuch] = useState(0);
  const [view, setView] = useState<"liste" | "karte">("liste");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [aktionTitles, setAktionTitles] = useState<Map<string, string>>(new Map());
  const [filters, setFilters] = useState<FilterState>(() => parseFilterParams(searchParams));
  // Aktionen aus einem geteilten Link werden beim ersten Laden vorausgewaehlt
  const vorauswahl = useRef(filters.geteilt);

  // Nur der geteilte Link filtert: dann heisst eine leere Liste, dass die Aktionen vorbei sind
  const nurGeteilt =
    filters.geteilt.length > 0 && buildFilterParams({ ...filters, geteilt: [] }).toString() === "";

  function handleFilterChange(newFilters: FilterState) {
    setFilters(newFilters);
    router.replace(`/?${buildFilterParams(newFilters)}`, { scroll: false });
  }

  useEffect(() => {
    // Ohne Wahlkreise fehlt nur dieser Filter, die Liste bleibt nutzbar
    ladeListe<{ nummer: number; name: string }>("/api/districts")
      .then(setWahlkreise)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params = buildFilterParams(filters);
    params.set("public", "true");
    // Antworten auf aeltere Filter verwerfen, wenn schon neu gefiltert wurde
    let aktuell = true;
    ladeListe<Aktion>(`/api/actions?${params}`)
      .then((data) => {
        if (!aktuell) return;
        setAktionen(data);
        setLadeFehler(false);
        if (vorauswahl.current.length > 0) {
          // Nur, was noch stattfindet und nicht voll ist
          const ids = data
            .filter((a) => vorauswahl.current.includes(a.id))
            .filter((a) => a.maxTeilnehmer === null || a._count.anmeldungen < a.maxTeilnehmer)
            .map((a) => a.id);
          vorauswahl.current = [];
          if (ids.length > 0) setSelectedIds(new Set(ids));
        }
        setAktionTitles((prev) => {
          const next = new Map(prev);
          for (const a of data) next.set(a.id, a.titel);
          return next;
        });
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
  }, [filters, ladeVersuch]);

  function handleRetry() {
    setLoading(true);
    setLadeVersuch((n) => n + 1);
  }

  const toggleSelection = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  return (
    <div className={selectedIds.size > 0 ? "pb-24" : ""}>
      <FilterBar filters={filters} onFilterChange={handleFilterChange} wahlkreise={wahlkreise} />

      <div className="max-w-7xl mx-auto px-4 py-4">
        {/* View toggle */}
        <div className="flex items-center justify-between mb-4">
          <h1 className="font-headline text-xl md:text-3xl font-bold text-primary case-ui">
            Aktionen
          </h1>
          <div className="flex overflow-hidden rounded-button border-ui border-line">
            <button
              onClick={() => setView("liste")}
              className={`px-4 py-2 text-sm font-bold case-ui tracking-ui min-h-[44px] transition-colors focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus ${
                view === "liste"
                  ? "bg-primary text-white"
                  : "bg-white text-ink hover:bg-hover-chip hover:text-hover-chip-ink"
              }`}
            >
              Liste
            </button>
            <button
              onClick={() => setView("karte")}
              className={`px-4 py-2 text-sm font-bold case-ui tracking-ui min-h-[44px] transition-colors border-l-ui border-line focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus ${
                view === "karte"
                  ? "bg-primary text-white"
                  : "bg-white text-ink hover:bg-hover-chip hover:text-hover-chip-ink"
              }`}
            >
              Karte
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64 text-ink font-bold case-ui tracking-ui">
            Lade Aktionen...
          </div>
        ) : ladeFehler ? (
          <LadeFehler onRetry={handleRetry} />
        ) : aktionen.length === 0 && nurGeteilt ? (
          <div className="bg-white rounded-card border-ui border-line p-8 text-center shadow-ui">
            <p className="font-headline font-bold text-lg case-ui tracking-ui">
              {filters.geteilt.length === 1
                ? "Die mit dir geteilte Aktion findet nicht mehr statt."
                : "Die mit dir geteilten Aktionen finden nicht mehr statt."}
            </p>
            <Button className="mt-4" onClick={() => handleFilterChange(LEERE_FILTER)}>
              Alle Aktionen anzeigen
            </Button>
          </div>
        ) : aktionen.length === 0 ? (
          <div className="bg-white rounded-card border-ui border-line p-8 text-center shadow-ui">
            <p className="font-headline font-bold text-lg case-ui tracking-ui">
              Aktuell keine Aktionen geplant.
            </p>
            <p className="text-gray-600 text-base mt-2">
              Schau später nochmal vorbei!
            </p>
          </div>
        ) : view === "liste" ? (
          <div className="space-y-3">
            {selectedIds.size === 0 && (
              <p className="text-base text-gray-500">
                Wähle eine oder mehrere Aktionen aus, um dich anzumelden.
              </p>
            )}
            {aktionen.map((aktion) => (
              <AktionCard
                key={aktion.id}
                aktion={aktion}
                selected={selectedIds.has(aktion.id)}
                onToggle={toggleSelection}
              />
            ))}
          </div>
        ) : (
          <AktionMap aktionen={aktionen} onSelect={toggleSelection} />
        )}
      </div>

      <SelectionBar
        selectedIds={Array.from(selectedIds)}
        aktionTitles={aktionTitles}
      />
    </div>
  );
}

export default function AktionenPage() {
  return (
    <Suspense>
      <AktionenPageInner />
    </Suspense>
  );
}
