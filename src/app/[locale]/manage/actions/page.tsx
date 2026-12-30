"use client";

import { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { useSession } from "next-auth/react";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import { toast, useToastLift } from "@/components/ui/Toaster";
import Select from "@/components/ui/Select";
import { isToday } from "date-fns/isToday";
import { isTomorrow } from "date-fns/isTomorrow";
import { isThisWeek } from "date-fns/isThisWeek";
import { hasStarted } from "@/lib/action-time";
import { formatDate } from "@/lib/dates";
import { useLocale, useTranslations } from "next-intl";
import { useLabels } from "@/components/useLabels";
import { isCategoryValue, type CategoryValue } from "@/lib/categories";
import PageHeader from "@/components/PageHeader";
import ShareLinkButton from "@/components/ShareLinkButton";
import { readJson, type ActionListItem, type ErrorBody, type MyTeam, type Team } from "@/lib/api";
import type { ActionStatus } from "@prisma/client";
import { downloadPath } from "@/lib/download-locale";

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

const DEFAULT_FILTERS: Filters = {
  dateFilter: "all",
  activeOnly: false,
  hidePast: true,
  categoryFilter: [],
  teamFilter: "",
  onlyOwn: false,
};

// Filters stay saved in the browser (per person), so they survive a
// page change or reload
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
        (k: unknown): k is string => isCategoryValue(k)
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
    // Storage not available (e.g. private window): filters only last until the reload
  }
}

export default function DashboardPage() {
  const locale = useLocale();
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  const { categoryLabel, categoryOptions } = useLabels();
  const { data: session, status: sessionStatus } = useSession();
  const isAdmin = session?.user.role === "ADMIN";
  const userId = session?.user.id;

  const [actions, setActions] = useState<Action[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [reactivateTarget, setReactivateTarget] = useState<Action | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Action | null>(null);

  // Filters: null until the saved values are loaded. That is only possible once
  // it is known who is logged in (on the server the session is always "loading")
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

  // Multiple selection for bulk recategorization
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

  // Teams for the team filter: all teams for admins, their own for experts
  useEffect(() => {
    if (!session) return;
    fetch(isAdmin ? "/api/teams" : "/api/me/teams")
      .then((r) => (r.ok ? readJson<TeamOption[]>(r) : []))
      .then((data) => {
        setTeams(data.map((t) => ({ id: t.id, name: t.name })));
        setTeamsLoaded(true);
      });
  }, [session, isAdmin]);

  // Experts with only one team need no team filter
  const showTeamFilter = isAdmin ? teams.length > 0 : teams.length > 1;

  // A saved team that no longer exists (or whose filter isn't shown at all)
  // would otherwise invisibly hide all actions
  const teamFilter =
    !teamsLoaded || (showTeamFilter && teams.some((t) => t.id === filters.teamFilter))
      ? filters.teamFilter
      : "";

  // Only offer "Filter zurücksetzen" when something differs from the default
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
      toast.success(t("manage.actions.cancelled"));
    } else {
      toast.error(t("manage.actions.cancelFailed"));
    }
  }

  async function confirmReactivate() {
    if (!reactivateTarget) return;
    const { id } = reactivateTarget;
    setReactivateTarget(null);
    const res = await fetch(`/api/actions/${id}/reactivate`, { method: "POST" });
    if (res.ok) {
      setActions((prev) => prev.map((a) => (a.id === id ? { ...a, status: "ACTIVE" } : a)));
      toast.success(t("manage.actions.reactivated"));
    } else {
      toast.error(apiErrorText(await readJson<ErrorBody>(res), t("manage.actions.reactivateFailed")));
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const { id, title } = deleteTarget;
    setDeleteTarget(null);
    const res = await fetch(`/api/actions/${id}`, { method: "DELETE" });
    if (res.ok) {
      setActions((prev) => prev.filter((a) => a.id !== id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      toast.success(t("manage.deleted", { name: title }));
    } else {
      toast.error(t("manage.actions.deleteFailed"));
    }
  }

  // Filter actions
  const filteredActions = actions.filter((a) => {
    // Status filter
    if (activeOnly && a.status === "CANCELLED") return false;

    // Team filter
    if (teamFilter && !a.teams.some((t) => t.id === teamFilter)) return false;

    // Only self-created ones
    if (onlyOwn && a.createdById !== userId) return false;

    // Hide past ones (older than 1 day)
    if (hidePast) {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 1);
      cutoff.setHours(0, 0, 0, 0);
      if (new Date(a.date) < cutoff) return false;
    }

    // Category filter
    if (categoryFilter.length > 0 && !categoryFilter.includes(a.category)) return false;

    // Date filter
    const date = new Date(a.date);
    if (dateFilter === "today" && !isToday(date)) return false;
    if (dateFilter === "tomorrow" && !isTomorrow(date)) return false;
    // weekStartsOn: 1 sets Monday as the first day of the week
    if (dateFilter === "week" && !isThisWeek(date, { weekStartsOn: 1 })) return false;

    return true;
  });

  // Build the export URL parameters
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
      toast.error(apiErrorText(data, t("manage.actions.categoryFailed")));
      return;
    }

    setActions((prev) =>
      prev.map((a) => (ids.includes(a.id) ? { ...a, category: bulkCategory } : a))
    );
    setSelectedIds(new Set());
    setBulkCategory("");
    toast.success(t("manage.actions.categoryChanged", { count: ids.length }));
  }

  // Only render once the saved filters are there, so the list doesn't
  // briefly flash with the default filters
  if (loading || savedFilters === null) {
    return <div className="text-gray-500 p-8">{t("manage.actions.loading")}</div>;
  }

  return (
    <div className={selectedIds.size > 0 ? "pb-40 sm:pb-28" : ""}>
      <PageHeader
        title={t("fields.actions")}
        actions={
          <>
            {filteredActions.length > 0 && (
              <>
                <a href={downloadPath(locale, `/api/actions/export?format=xlsx${exportQuery}`)}>
                  <Button variant="outline" size="sm">{t("manage.actions.excel")}</Button>
                </a>
                <a href={downloadPath(locale, `/api/actions/export?format=txt${exportQuery}`)}>
                  <Button variant="outline" size="sm">{t("manage.actions.signalText")}</Button>
                </a>
              </>
            )}
            <Link href="/manage/actions/new">
              <Button>{t("manage.actions.new")}</Button>
            </Link>
          </>
        }
      />

      {/* Filter */}
      <div className="mb-8 bg-white rounded-card border-ui border-line p-4 shadow-ui">
        <div className="flex items-center justify-between gap-4 pb-3 mb-4 border-b-ui border-line">
          <h2 className="font-headline text-lg font-bold case-ui">{t("manage.actions.filter.title")}</h2>
          {filtersActive && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-bold case-ui tracking-ui text-ink underline underline-offset-2 cursor-pointer hover:text-primary hover:decoration-2 focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus"
            >
              {t("manage.actions.filter.reset")}
            </button>
          )}
        </div>
        <div className="space-y-4">
          <FilterRow label={t("manage.actions.filter.period")}>
            {DATE_FILTERS.map((value) => (
              <Button
                key={value}
                variant={dateFilter === value ? "primary" : "outline"}
                size="sm"
                aria-pressed={dateFilter === value}
                onClick={() => updateFilter("dateFilter", value)}
              >
                {t(`manage.actions.filter.${value}`)}
              </Button>
            ))}
          </FilterRow>
          <FilterRow label={t("manage.actions.filter.type")}>
            <Button
              variant={categoryFilter.length === 0 ? "primary" : "outline"}
              size="sm"
              aria-pressed={categoryFilter.length === 0}
              onClick={() => updateFilter("categoryFilter", [])}
            >
              {t("manage.actions.filter.all")}
            </Button>
            {categoryOptions.map((cat) => (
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
            <FilterRow label={t("manage.actions.filter.team")}>
              <div className="w-full sm:w-64">
                <Select
                  aria-label={t("manage.actions.filter.team")}
                  value={teamFilter}
                  onChange={(e) => updateFilter("teamFilter", e.target.value)}
                  options={teams.map((t) => ({ value: t.id, label: t.name }))}
                  placeholder={t("manage.allTeams")}
                />
              </div>
            </FilterRow>
          )}
          <FilterRow label={t("manage.actions.filter.hide")}>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-6">
              <FilterCheckbox
                checked={activeOnly}
                onChange={(checked) => updateFilter("activeOnly", checked)}
              >
                {t("manage.actions.filter.cancelled")}
              </FilterCheckbox>
              <FilterCheckbox
                checked={hidePast}
                onChange={(checked) => updateFilter("hidePast", checked)}
              >
                {t("manage.actions.filter.past")}
              </FilterCheckbox>
              <FilterCheckbox
                checked={onlyOwn}
                onChange={(checked) => updateFilter("onlyOwn", checked)}
              >
                {t("manage.actions.filter.others")}
              </FilterCheckbox>
            </div>
          </FilterRow>
        </div>
      </div>

      {filteredActions.length === 0 ? (
        <div className="bg-white rounded-card border-ui border-line shadow-ui p-8 text-center text-gray-500">
          <p>{t("manage.actions.none")}</p>
          {actions.length === 0 && (
            <Link href="/manage/actions/new" className="text-primary font-bold hover:underline mt-2 inline-block">
              {t("manage.actions.createFirst")}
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
            {t("manage.actions.selectAll")}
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
                    aria-label={t("manage.actions.select", { title: action.title })}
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
                      📅 {formatDate(locale, action.date, "weekdayAndDate")} · {action.startTime} – {action.endTime}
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
                      👥{" "}
                      {action.maxParticipants
                        ? t("manage.actions.signupsOfPlaces", { count: action._count.signups, places: action.maxParticipants })
                        : t("manage.actions.signups", { count: action._count.signups })}
                    </p>
                  </div>
                </div>
                </div>

                {/* At most 20rem wide next to the text, so the buttons wrap on tablets */}
                <div className="flex flex-col gap-2 shrink-0 sm:max-w-xs xl:max-w-none sm:flex-row sm:flex-wrap items-start">
                  <Link href={`/manage/actions/${action.id}/signups`} className="sm:w-auto self-start">
                    <Button variant="outline" size="sm" className="w-full sm:w-auto">
                      {t("manage.signups")}
                    </Button>
                  </Link>
                  <div className="flex flex-wrap gap-2 w-full sm:w-auto self-start items-center">
                    <Link href={`/manage/actions/${action.id}`} className="flex-1 sm:flex-none self-start">
                      <Button variant="outline" size="sm" className="w-full sm:w-auto">
                        {t("manage.edit")}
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
                        {t("manage.actions.cancel")}
                      </Button>
                    )}
                    {action.status === "CANCELLED" && !hasStarted(action) && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-none self-start"
                        onClick={() => setReactivateTarget(action)}
                      >
                        {t("manage.actions.reactivate")}
                      </Button>
                    )}
                    {isAdmin && (
                      <Button
                        variant="danger"
                        size="sm"
                        className="flex-none self-start"
                        onClick={() => setDeleteTarget(action)}
                      >
                        {t("manage.delete")}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {/* Action bar for the multiple selection */}
      {selectedIds.size > 0 && (
        <div ref={bulkBarRef} className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t-ui border-line p-4 shadow-ui-up">
          <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-end gap-3">
            <p className="text-sm font-bold case-ui sm:mb-2">
              {t("manage.actions.selected", { count: selectedIds.size })}
            </p>
            <div className="sm:w-64">
              <Select
                label={t("manage.actions.changeTypeTo")}
                value={bulkCategory}
                onChange={(e) => setBulkCategory(isCategoryValue(e.target.value) ? e.target.value : "")}
                options={categoryOptions}
                placeholder={t("manage.pleaseChoose")}
              />
            </div>
            <div className="flex flex-wrap gap-2 sm:mb-0">
              <Button
                onClick={() => setBulkConfirm(true)}
                disabled={!bulkCategory || bulkSaving}
              >
                {t("manage.actions.changeCategory")}
              </Button>
              {/* Cancelled actions don't belong in a link to join in */}
              <ShareLinkButton
                actionIds={shareableSelection.map((a) => a.id)}
                title={shareableSelection.map((a) => a.title)}
              />
              <Button variant="secondary" onClick={() => setSelectedIds(new Set())}>
                {t("manage.actions.clearSelection")}
              </Button>
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={bulkConfirm}
        onClose={() => setBulkConfirm(false)}
        title={t("manage.actions.changeCategory")}
      >
        <p className="mb-6 text-gray-700">
          {t("manage.actions.changeCategoryText", { count: selectedIds.size, category: categoryLabel(bulkCategory) })}
        </p>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="secondary" onClick={() => setBulkConfirm(false)}>
            {t("common.cancel")}
          </Button>
          <Button onClick={confirmBulkCategory} disabled={bulkSaving}>
            {bulkSaving ? t("manage.actions.changing") : t("manage.actions.change")}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={cancelId !== null}
        onClose={() => setCancelId(null)}
        title={t("manage.actions.cancelTitle")}
      >
        <p className="mb-6 text-gray-700">
          {t("manage.actions.cancelText")}
        </p>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="secondary" onClick={() => setCancelId(null)}>
            {t("manage.actions.keep")}
          </Button>
          <Button variant="danger" onClick={confirmCancel}>
            {t("manage.actions.cancel")}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={reactivateTarget !== null}
        onClose={() => setReactivateTarget(null)}
        title={t("manage.actions.reactivateTitle")}
      >
        <p className="mb-6 text-gray-700">
          {t("manage.actions.reactivateText", {
            title: reactivateTarget?.title ?? "",
            count: reactivateTarget?._count.signups ?? 0,
          })}
        </p>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="secondary" onClick={() => setReactivateTarget(null)}>
            {t("common.cancel")}
          </Button>
          <Button onClick={confirmReactivate}>
            {t("manage.actions.reactivate")}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t("manage.actions.deleteTitle")}
      >
        <p className="mb-6 text-gray-700">
          {t.rich("manage.actions.deleteText", {
            title: deleteTarget?.title ?? "",
            count: deleteTarget?._count.signups ?? 0,
            strong: (text) => <strong>{text}</strong>,
          })}
        </p>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            {t("common.cancel")}
          </Button>
          <Button variant="danger" onClick={confirmDelete}>
            {t("manage.deletePermanently")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

// One filter row: label on the left, above it on phones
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
  const t = useTranslations("enums.actionStatus");
  switch (status) {
    case "ACTIVE":
      return <Badge variant="success">{t("ACTIVE")}</Badge>;
    case "CHANGED":
      return <Badge variant="warning">{t("CHANGED")}</Badge>;
    case "CANCELLED":
      return <Badge variant="danger">{t("CANCELLED")}</Badge>;
    default:
      return <Badge>{status}</Badge>;
  }
}