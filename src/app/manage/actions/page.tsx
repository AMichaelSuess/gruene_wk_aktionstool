"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import { toast, useToastLift } from "@/components/ui/Toaster";
import Select from "@/components/ui/Select";
import { format } from "date-fns/format";
import { isToday } from "date-fns/isToday";
import { isTomorrow } from "date-fns/isTomorrow";
import { isThisWeek } from "date-fns/isThisWeek";
import { de } from "date-fns/locale/de";
import { CATEGORIES, isCategoryValue, categoryLabel, type CategoryValue } from "@/lib/kategorien";
import PageHeader from "@/components/PageHeader";
import ShareLinkButton from "@/components/LinkTeilenButton";
import { readJson, type ActionListItem, type ErrorBody, type MyTeam, type Team } from "@/lib/api";
import { apiErrorText } from "@/lib/error-text";
import type { ActionStatus } from "@prisma/client";

type Action = ActionListItem;
type TeamOption = Team | MyTeam;

type DateFilter = "all" | "today" | "tomorrow" | "week";

interface Filters {
  dateFilter: DateFilter;
  activeOnly: boolean;
  hidePast: boolean;
  categoryFilter: string[];
  teamFilter: string;
  onlyOwn: boolean;
}

const DATE_FILTERS: DateFilter[] = ["all", "today", "tomorrow", "week"];

const DATE_FILTER_OPTIONS: { value: DateFilter; label: string }[] = [
  { value: "all", label: "Alle" },
  { value: "today", label: "Heute" },
  { value: "tomorrow", label: "Morgen" },
  { value: "week", label: "Diese Woche" },
];

const DEFAULT_FILTERS: Filters = {
  dateFilter: "all",
  activeOnly: false,
  hidePast: true,
  categoryFilter: [],
  teamFilter: "",
  onlyOwn: false,
};

// Filter bleiben im Browser gespeichert (pro Person), damit sie nach einem
// Seitenwechsel oder Neuladen erhalten bleiben
function filterStorageKey(userId: string) {
  return `dashboard-filter:${userId}`;
}

function isDateFilter(value: unknown): value is DateFilter {
  return DATE_FILTERS.some((f) => f === value);
}

/** Filters saved before the English names: old keys and date filter values */
function legacyFilters(data: Record<string, unknown>): Record<string, unknown> {
  const dates: Record<string, DateFilter> = { "alle": "all", "heute": "today", "morgen": "tomorrow", "woche": "week" };
  const { "kategorieFilter": categoryFilter, "nurEigene": onlyOwn, ...rest } = data;
  const dateFilter = typeof rest.dateFilter === "string" ? (dates[rest.dateFilter] ?? rest.dateFilter) : rest.dateFilter;
  return { categoryFilter, onlyOwn, ...rest, dateFilter };
}

function loadFilters(userId: string): Partial<Filters> {
  try {
    const raw = localStorage.getItem(filterStorageKey(userId));
    if (!raw) return {};
    const data = legacyFilters(JSON.parse(raw) as Record<string, unknown>) as Partial<Record<keyof Filters, unknown>>;
    const result: Partial<Filters> = {};
    if (isDateFilter(data.dateFilter)) result.dateFilter = data.dateFilter;
    if (typeof data.activeOnly === "boolean") result.activeOnly = data.activeOnly;
    if (typeof data.hidePast === "boolean") result.hidePast = data.hidePast;
    if (Array.isArray(data.categoryFilter)) {
      result.categoryFilter = data.categoryFilter.filter(
        (k: unknown): k is string => typeof k === "string" && CATEGORIES.some((cat) => cat.value === k)
      );
    }
    if (typeof data.teamFilter === "string") result.teamFilter = data.teamFilter;
    if (typeof data.onlyOwn === "boolean") result.onlyOwn = data.onlyOwn;
    return result;
  } catch {
    return {};
  }
}

function saveFilters(userId: string, filters: Filters) {
  try {
    localStorage.setItem(filterStorageKey(userId), JSON.stringify(filters));
  } catch {
    // Speicher nicht verfuegbar (z. B. privates Fenster): Filter gelten nur bis zum Neuladen
  }
}

export default function DashboardPage() {
  const { data: session, status: sessionStatus } = useSession();
  const isAdmin = session?.user.role === "ADMIN";
  const userId = session?.user.id;

  const [actions, setActions] = useState<Action[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Action | null>(null);

  // Filter: null, bis die gespeicherten Werte geladen sind. Das geht erst, wenn
  // feststeht, wer eingeloggt ist (auf dem Server ist die Session immer "loading")
  const [savedFilters, setSavedFilters] = useState<Filters | null>(null);
  if (savedFilters === null && sessionStatus !== "loading") {
    setSavedFilters({ ...DEFAULT_FILTERS, ...(userId ? loadFilters(userId) : {}) });
  }
  const filters = savedFilters ?? DEFAULT_FILTERS;
  const { dateFilter, activeOnly, hidePast, categoryFilter, onlyOwn } = filters;
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [teamsLoaded, setTeamsLoaded] = useState(false);

  function updateFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    const next = { ...filters, [key]: value };
    setSavedFilters(next);
    if (userId) saveFilters(userId, next);
  }

  function resetFilters() {
    setSavedFilters(DEFAULT_FILTERS);
    if (userId) saveFilters(userId, DEFAULT_FILTERS);
  }

  // Mehrfachauswahl fuer die Bulk-Umkategorisierung
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCategory, setBulkCategory] = useState<CategoryValue | "">("");
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const bulkBarRef = useRef<HTMLDivElement>(null);
  useToastLift(bulkBarRef, selectedIds.size > 0);

  useEffect(() => {
    fetch("/api/actions")
      .then((r) => readJson<Action[]>(r))
      .then((data) => {
        setActions(data);
        setLoading(false);
      });
  }, []);

  // Teams fuer den Team-Filter: Admins alle Teams, Expert*innen ihre eigenen
  useEffect(() => {
    if (!session) return;
    fetch(isAdmin ? "/api/teams" : "/api/me/teams")
      .then((r) => (r.ok ? readJson<TeamOption[]>(r) : []))
      .then((data) => {
        setTeams(data.map((t) => ({ id: t.id, name: t.name })));
        setTeamsLoaded(true);
      });
  }, [session, isAdmin]);

  // Expert*innen mit nur einem Team brauchen keinen Team-Filter
  const showTeamFilter = isAdmin ? teams.length > 0 : teams.length > 1;

  // Ein gespeichertes Team, das es nicht mehr gibt (oder dessen Filter gar nicht
  // angezeigt wird), wuerde sonst unsichtbar alle Aktionen ausblenden
  const teamFilter =
    !teamsLoaded || (showTeamFilter && teams.some((t) => t.id === filters.teamFilter))
      ? filters.teamFilter
      : "";

  // "Filter zurücksetzen" nur anbieten, wenn etwas vom Standard abweicht
  const filtersActive =
    dateFilter !== DEFAULT_FILTERS.dateFilter ||
    activeOnly !== DEFAULT_FILTERS.activeOnly ||
    hidePast !== DEFAULT_FILTERS.hidePast ||
    categoryFilter.length > 0 ||
    teamFilter !== DEFAULT_FILTERS.teamFilter ||
    onlyOwn !== DEFAULT_FILTERS.onlyOwn;

  function handleCancel(id: string) {
    setCancelId(id);
  }

  async function confirmCancel() {
    if (!cancelId) return;
    const id = cancelId;
    setCancelId(null);
    const res = await fetch(`/api/actions/${id}/cancel`, { method: "POST" });
    if (res.ok) {
      setActions((prev) => prev.map((a) => (a.id === id ? { ...a, status: "CANCELLED" } : a)));
      toast.success("Die Aktion wurde abgesagt.");
    } else {
      toast.error("Die Aktion konnte nicht abgesagt werden.");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const { id, title: title } = deleteTarget;
    setDeleteTarget(null);
    const res = await fetch(`/api/actions/${id}`, { method: "DELETE" });
    if (res.ok) {
      setActions((prev) => prev.filter((a) => a.id !== id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      toast.success(`„${title}“ wurde gelöscht.`);
    } else {
      toast.error("Die Aktion konnte nicht gelöscht werden.");
    }
  }

  // Aktionen filtern
  const filteredActions = actions.filter((a) => {
    // Status Filter
    if (activeOnly && a.status === "CANCELLED") return false;

    // Team Filter
    if (teamFilter && !a.teams.some((t) => t.id === teamFilter)) return false;

    // Nur selbst angelegte
    if (onlyOwn && a.createdById !== userId) return false;

    // Vergangene ausblenden (älter als 1 Tag)
    if (hidePast) {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 1);
      cutoff.setHours(0, 0, 0, 0);
      if (new Date(a.date) < cutoff) return false;
    }

    // Kategorie Filter
    if (categoryFilter.length > 0 && !categoryFilter.includes(a.category)) return false;

    // Datums Filter
    const date = new Date(a.date);
    if (dateFilter === "today" && !isToday(date)) return false;
    if (dateFilter === "tomorrow" && !isTomorrow(date)) return false;
    // weekStartsOn: 1 setzt Montag als ersten Tag der Woche
    if (dateFilter === "week" && !isThisWeek(date, { weekStartsOn: 1 })) return false;

    return true;
  });

  // Export-URL Parameter aufbauen
  const exportParams = new URLSearchParams();
  if (dateFilter !== "all") exportParams.set("dateFilter", dateFilter);
  if (activeOnly) exportParams.set("activeOnly", "true");
  if (hidePast) exportParams.set("hidePast", "true");
  if (categoryFilter.length > 0) exportParams.set("category", categoryFilter.join(","));
  if (teamFilter) exportParams.set("teamId", teamFilter);
  if (onlyOwn) exportParams.set("mine", "true");
  const exportQuery = exportParams.toString() ? `&${exportParams.toString()}` : "";

  function toggleCategoryFilter(value: string) {
    updateFilter(
      "categoryFilter",
      categoryFilter.includes(value)
        ? categoryFilter.filter((k) => k !== value)
        : [...categoryFilter, value]
    );
  }

  function toggleSelection(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const shareableSelection = actions.filter((a) => selectedIds.has(a.id) && a.status !== "CANCELLED");

  const allVisibleSelected =
    filteredActions.length > 0 && filteredActions.every((a) => selectedIds.has(a.id));

  function toggleSelectAll() {
    setSelectedIds(allVisibleSelected ? new Set() : new Set(filteredActions.map((a) => a.id)));
  }

  async function confirmBulkCategory() {
    if (!bulkCategory || selectedIds.size === 0) return;
    setBulkSaving(true);
    const ids = Array.from(selectedIds);

    const res = await fetch("/api/actions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, category: bulkCategory }),
    });

    setBulkSaving(false);
    setBulkConfirm(false);

    if (!res.ok) {
      const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
      toast.error(apiErrorText(data, "Die Kategorie konnte nicht geändert werden."));
      return;
    }

    setActions((prev) =>
      prev.map((a) => (ids.includes(a.id) ? { ...a, category: bulkCategory } : a))
    );
    setSelectedIds(new Set());
    setBulkCategory("");
    toast.success(
      `Kategorie von ${ids.length} Aktion${ids.length !== 1 ? "en" : ""} geändert.`
    );
  }

  // Erst rendern, wenn die gespeicherten Filter da sind, damit die Liste nicht
  // kurz mit den Standardfiltern aufblitzt
  if (loading || savedFilters === null) {
    return <div className="text-gray-500 p-8">Lade Aktionen...</div>;
  }

  return (
    <div className={selectedIds.size > 0 ? "pb-40 sm:pb-28" : ""}>
      <PageHeader
        title="Aktionen"
        actions={
          <>
            {filteredActions.length > 0 && (
              <>
                <a href={`/api/actions/export?format=xlsx${exportQuery}`}>
                  <Button variant="outline" size="sm">Excel exportieren</Button>
                </a>
                <a href={`/api/actions/export?format=txt${exportQuery}`}>
                  <Button variant="outline" size="sm">Signal-Text</Button>
                </a>
              </>
            )}
            <Link href="/manage/actions/new">
              <Button>Neue Aktion</Button>
            </Link>
          </>
        }
      />

      {/* Filter */}
      <div className="mb-8 bg-white rounded-card border-ui border-line p-4 shadow-ui">
        <div className="flex items-center justify-between gap-4 pb-3 mb-4 border-b-ui border-line">
          <h2 className="font-headline text-lg font-bold case-ui">Filter</h2>
          {filtersActive && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-bold case-ui tracking-ui text-ink underline underline-offset-2 cursor-pointer hover:text-primary hover:decoration-2 focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus"
            >
              Filter zurücksetzen
            </button>
          )}
        </div>
        <div className="space-y-4">
          <FilterRow label="Zeitraum">
            {DATE_FILTER_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                variant={dateFilter === opt.value ? "primary" : "outline"}
                size="sm"
                aria-pressed={dateFilter === opt.value}
                onClick={() => updateFilter("dateFilter", opt.value)}
              >
                {opt.label}
              </Button>
            ))}
          </FilterRow>
          <FilterRow label="Art">
            <Button
              variant={categoryFilter.length === 0 ? "primary" : "outline"}
              size="sm"
              aria-pressed={categoryFilter.length === 0}
              onClick={() => updateFilter("categoryFilter", [])}
            >
              Alle
            </Button>
            {CATEGORIES.map((cat) => (
              <Button
                key={cat.value}
                variant={categoryFilter.includes(cat.value) ? "primary" : "outline"}
                size="sm"
                aria-pressed={categoryFilter.includes(cat.value)}
                onClick={() => toggleCategoryFilter(cat.value)}
              >
                {cat.label}
              </Button>
            ))}
          </FilterRow>
          {showTeamFilter && (
            <FilterRow label="Team">
              <div className="w-full sm:w-64">
                <Select
                  aria-label="Team"
                  value={teamFilter}
                  onChange={(e) => updateFilter("teamFilter", e.target.value)}
                  options={teams.map((t) => ({ value: t.id, label: t.name }))}
                  placeholder="Alle Teams"
                />
              </div>
            </FilterRow>
          )}
          <FilterRow label="Ausblenden">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-6">
              <FilterCheckbox
                checked={activeOnly}
                onChange={(checked) => updateFilter("activeOnly", checked)}
              >
                Abgesagte
              </FilterCheckbox>
              <FilterCheckbox
                checked={hidePast}
                onChange={(checked) => updateFilter("hidePast", checked)}
              >
                Vergangene (älter als 1 Tag)
              </FilterCheckbox>
              <FilterCheckbox
                checked={onlyOwn}
                onChange={(checked) => updateFilter("onlyOwn", checked)}
              >
                Von anderen angelegte
              </FilterCheckbox>
            </div>
          </FilterRow>
        </div>
      </div>

      {filteredActions.length === 0 ? (
        <div className="bg-white rounded-card border-ui border-line shadow-ui p-8 text-center text-gray-500">
          <p>Keine Aktionen für diese Filter gefunden.</p>
          {actions.length === 0 && (
            <Link href="/manage/actions/new" className="text-primary font-bold hover:underline mt-2 inline-block">
              Erste Aktion anlegen
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm font-bold case-ui cursor-pointer">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleSelectAll}
              className="w-4 h-4 accent-primary cursor-pointer"
            />
            Alle auswählen
          </label>
          {filteredActions.map((action) => (
            <div
              key={action.id}
              className={`bg-white rounded-card border-ui shadow-ui p-4 ${
                selectedIds.has(action.id) ? "border-primary" : "border-line"
              }`}
            >
              <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
                <div className="flex flex-1 gap-3">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(action.id)}
                    onChange={() => toggleSelection(action.id)}
                    aria-label={`${action.title} auswählen`}
                    className="w-4 h-4 mt-1 accent-primary cursor-pointer shrink-0"
                  />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-wrap gap-2 mb-1">
                    <h3 className="min-w-0 break-words hyphens-auto font-headline font-bold text-primary case-ui tracking-ui">{action.title}</h3>
                    <StatusBadge status={action.status} />
                    {action.category && (
                      <Badge variant="info">{categoryLabel(action.category)}</Badge>
                    )}
                  </div>
                  <div className="text-sm text-ink space-y-0.5">
                    <p>
                      📅 {format(new Date(action.date), "EEEE, d. MMMM yyyy", { locale: de })} · {action.startTime} – {action.endTime}
                    </p>
                    <p>📍 {action.address}</p>
                    {action.teams.length > 0 && (
                      <p className="flex flex-wrap gap-1">
                        {action.teams.map((team) => (
                          <span
                            key={team.id}
                            className="text-xs font-bold case-ui tracking-ui rounded-badge bg-ink text-white px-2 py-0.5 inline-block mt-1"
                          >
                            {team.name}
                          </span>
                        ))}
                      </p>
                    )}
                    <p className="pt-1">
                      👥 {action._count.signups} Anmeldungen
                      {action.maxParticipants ? ` / ${action.maxParticipants} Plätze` : ""}
                    </p>
                  </div>
                </div>
                </div>

                {/* Neben dem Text hoechstens 20rem breit, damit die Knoepfe auf Tablets umbrechen */}
                <div className="flex flex-col gap-2 shrink-0 sm:max-w-xs xl:max-w-none sm:flex-row sm:flex-wrap items-start">
                  <Link href={`/manage/actions/${action.id}/signups`} className="sm:w-auto self-start">
                    <Button variant="outline" size="sm" className="w-full sm:w-auto">
                      Anmeldungen
                    </Button>
                  </Link>
                  <div className="flex flex-wrap gap-2 w-full sm:w-auto self-start items-center">
                    <Link href={`/manage/actions/${action.id}`} className="flex-1 sm:flex-none self-start">
                      <Button variant="outline" size="sm" className="w-full sm:w-auto">
                        Bearbeiten
                      </Button>
                    </Link>
                    {action.status !== "CANCELLED" && (
                      <ShareLinkButton
                        actionIds={[action.id]}
                        title={[action.title]}
                        variant="outline"
                        size="sm"
                        className="flex-none self-start"
                      />
                    )}
                    {action.status !== "CANCELLED" && (
                      <Button
                        variant="danger"
                        size="sm"
                        className="flex-none self-start"
                        onClick={() => handleCancel(action.id)}
                      >
                        Absagen
                      </Button>
                    )}
                    {isAdmin && (
                      <Button
                        variant="danger"
                        size="sm"
                        className="flex-none self-start"
                        onClick={() => setDeleteTarget(action)}
                      >
                        Löschen
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {/* Aktionsleiste fuer die Mehrfachauswahl */}
      {selectedIds.size > 0 && (
        <div ref={bulkBarRef} className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t-ui border-line p-4 shadow-ui-up">
          <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-end gap-3">
            <p className="text-sm font-bold case-ui sm:mb-2">
              {selectedIds.size} Aktion{selectedIds.size !== 1 ? "en" : ""} ausgewählt
            </p>
            <div className="sm:w-64">
              <Select
                label="Art der Aktion ändern in"
                value={bulkCategory}
                onChange={(e) => setBulkCategory(isCategoryValue(e.target.value) ? e.target.value : "")}
                options={CATEGORIES}
                placeholder="Bitte wählen"
              />
            </div>
            <div className="flex flex-wrap gap-2 sm:mb-0">
              <Button
                onClick={() => setBulkConfirm(true)}
                disabled={!bulkCategory || bulkSaving}
              >
                Kategorie ändern
              </Button>
              {/* Abgesagte Aktionen gehoeren nicht in einen Link zum Mitmachen */}
              <ShareLinkButton
                actionIds={shareableSelection.map((a) => a.id)}
                title={shareableSelection.map((a) => a.title)}
              />
              <Button variant="secondary" onClick={() => setSelectedIds(new Set())}>
                Auswahl aufheben
              </Button>
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={bulkConfirm}
        onClose={() => setBulkConfirm(false)}
        title="Kategorie ändern"
      >
        <p className="mb-6 text-gray-700">
          Die Art von {selectedIds.size} Aktion{selectedIds.size !== 1 ? "en" : ""} wird auf
          &bdquo;{categoryLabel(bulkCategory)}&ldquo; geändert. Es werden keine E-Mails
          verschickt.
        </p>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="secondary" onClick={() => setBulkConfirm(false)}>
            Abbrechen
          </Button>
          <Button onClick={confirmBulkCategory} disabled={bulkSaving}>
            {bulkSaving ? "Wird geändert..." : "Ändern"}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={cancelId !== null}
        onClose={() => setCancelId(null)}
        title="Aktion absagen"
      >
        <p className="mb-6 text-gray-700">
          Aktion wirklich absagen? Alle Angemeldeten werden benachrichtigt.
        </p>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="secondary" onClick={() => setCancelId(null)}>
            Abbrechen
          </Button>
          <Button variant="danger" onClick={confirmCancel}>
            Absagen
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Aktion endgültig löschen"
      >
        <p className="mb-6 text-gray-700">
          &bdquo;{deleteTarget?.title}&ldquo; wird endgültig gelöscht
          {deleteTarget && deleteTarget._count.signups > 0
            ? `, zusammen mit ${deleteTarget._count.signups} Anmeldung${deleteTarget._count.signups !== 1 ? "en" : ""}`
            : ""}
          . Es werden <strong>keine</strong> E-Mails verschickt. Das kann nicht rückgängig gemacht
          werden. Wenn die Angemeldeten benachrichtigt werden sollen, sage die Aktion stattdessen ab.
        </p>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Abbrechen
          </Button>
          <Button variant="danger" onClick={confirmDelete}>
            Endgültig löschen
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

// Eine Filterzeile: Beschriftung links, auf dem Handy darueber
function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:gap-4">
      <span className="text-sm font-bold case-ui sm:w-32 shrink-0">{label}</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

function FilterCheckbox({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-baseline gap-2 text-sm cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="self-center w-5 h-5 accent-primary cursor-pointer"
      />
      {children}
    </label>
  );
}

function StatusBadge({ status }: { status: ActionStatus }) {
  switch (status) {
    case "ACTIVE":
      return <Badge variant="success">Aktiv</Badge>;
    case "CHANGED":
      return <Badge variant="warning">Geändert</Badge>;
    case "CANCELLED":
      return <Badge variant="danger">Abgesagt</Badge>;
    default:
      return <Badge>{status}</Badge>;
  }
}