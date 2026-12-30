"use client";

import type { Translate } from "@/i18n/messages";
import { useEffect, useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { useSession } from "next-auth/react";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { toast } from "@/components/ui/Toaster";
import PageHeader from "@/components/PageHeader";
import { readJson, type AdminUser, type ErrorBody, type TeamMember } from "@/lib/api";
import { useLabels } from "@/components/useLabels";
import { isPlatformAdmin, isStaff } from "@/lib/roles";
import { useTranslations } from "next-intl";

// Experts get the members of their teams, admins everyone in the chapter with more fields
type User = TeamMember | AdminUser;

const ROLES = ["VOLUNTEER", "EXPERT", "ADMIN", "PLATFORM_ADMIN"] as const;
const STATUSES = ["active", "inactive"] as const;

// As high as the search field next to them
const FILTER_HEIGHT = "min-h-[calc(2.6rem+2*var(--t-border))]";

/** "" = no filter. All that are set have to match */
const NO_FILTER = { search: "", role: "", status: "" };

const shownRole = (user: User) => (isPlatformAdmin(user) ? "PLATFORM_ADMIN" : user.role);
const statusOf = (user: User) => (user.active ? "active" : "inactive");

/** Every word of the search is in the name, the address or a team */
function matches(user: User, { search, role, status }: typeof NO_FILTER): boolean {
  const text = [user.name, user.email, ...user.teams.map(({ name }) => name)].join(" ").toLowerCase();
  return (
    search.toLowerCase().split(/\s+/).every((word) => text.includes(word)) &&
    (!role || shownRole(user) === role) &&
    (!status || statusOf(user) === status)
  );
}

// Admins have access to all teams through their role
function teamsText(t: Translate, user: User) {
  if (user.role === "ADMIN") return t("manage.allTeams");
  return user.teams.length > 0 ? user.teams.map((t) => t.name).join(", ") : "–";
}

function RoleBadge({ user }: { user: User }) {
  const { roleLabel } = useLabels();
  return (
    <Badge variant={user.role === "ADMIN" ? "info" : "default"}>
      {roleLabel(user)}
    </Badge>
  );
}

function StatusBadge({ user }: { user: User }) {
  const t = useTranslations("enums.accountStatus");
  return (
    <Badge variant={user.active ? "success" : "danger"}>
      {t(statusOf(user))}
    </Badge>
  );
}

export default function UsersPage() {
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  // Experts only see the members of their teams here, without editing
  const { data: session } = useSession();
  const isAdmin = session?.user.role === "ADMIN";
  const [filter, setFilter] = useState(NO_FILTER);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [removeTarget, setRemoveTarget] = useState<User | null>(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    fetch("/api/users")
      .then((r) => readJson<User[]>(r))
      .then((data) => {
        setUsers(data);
        setLoading(false);
      });
  }, []);

  const shown = useMemo(() => users.filter((user) => matches(user, filter)), [users, filter]);
  const updateFilter = (changes: Partial<typeof NO_FILTER>) => setFilter((prev) => ({ ...prev, ...changes }));

  async function toggleActive(user: User) {
    const res = await fetch(`/api/users/${user.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !user.active }),
    });
    if (!res.ok) {
      const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
      toast.error(apiErrorText(data, t("manage.users.statusFailed")));
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, active: !u.active } : u)));
    toast.success(t(user.active ? "manage.users.deactivated" : "manage.users.activated", { name: user.name }));
  }

  async function confirmRemoval() {
    if (!removeTarget) return;
    const { id, name } = removeTarget;
    setRemoving(true);
    const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
    setRemoving(false);
    setRemoveTarget(null);
    if (!res.ok) {
      const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
      toast.error(apiErrorText(data, t("manage.users.removeFailed")));
      return;
    }
    setUsers((prev) => prev.filter((u) => u.id !== id));
    toast.success(t("manage.users.removed", { name }));
  }

  const actionCount = removeTarget && "_count" in removeTarget ? removeTarget._count.actions : 0;

  function renderActions(user: User, align: string) {
    if (user.platformAdmin) return <p className="text-sm text-gray-600">{t("manage.users.platformAdmin")}</p>;
    return (
      <div className={`flex flex-wrap gap-2 ${align}`}>
        <Link href={`/manage/users/${user.id}`}>
          <Button variant="outline" size="sm">{t("manage.edit")}</Button>
        </Link>
        {/* Deactivating or removing yourself locks you out */}
        {user.id !== session?.user.id && (
          <>
            <Button variant="outline" size="sm" onClick={() => toggleActive(user)}>
              {user.active ? t("manage.users.deactivate") : t("manage.users.activate")}
            </Button>
            <Button variant="danger" size="sm" onClick={() => setRemoveTarget(user)}>
              {t("manage.users.remove")}
            </Button>
          </>
        )}
      </div>
    );
  }

  function renderList() {
    if (shown.length === 0) return <p className="text-gray-600">{t("manage.users.noMatch")}</p>;
    return (
      <>
        {/* Cards up to 1280px: next to the sidebar the table is otherwise too wide
            and the email or buttons would be cut off */}
        <div className="xl:hidden grid grid-cols-1 md:grid-cols-2 gap-4">
          {shown.map((user) => (
            <div key={user.id} className="bg-white rounded-card border-ui border-line p-4 shadow-ui">
              <div className="font-medium">{user.name}</div>
              <div className="text-sm text-gray-700 break-all">{user.email}</div>
              <div className="flex flex-wrap gap-2 mt-2">
                <RoleBadge user={user} />
                {isAdmin && <StatusBadge user={user} />}
              </div>
              {isStaff(user) && (
                <div className="text-sm text-gray-700 mt-2">
                  <span className="font-bold">{t("fields.teams")}:</span> {teamsText(t, user)}
                </div>
              )}
              {isAdmin && <div className="mt-3">{renderActions(user, "justify-start")}</div>}
            </div>
          ))}
        </div>

        {/* Wide screens: table */}
        <div className="hidden xl:block rounded-card border-ui border-line overflow-x-auto shadow-ui">
          <table className="w-full">
            <thead className="bg-muted border-b-ui border-line">
              <tr>
                <th className="text-left px-4 py-3 text-sm font-bold text-ink case-ui tracking-ui">{t("fields.name")}</th>
                <th className="text-left px-4 py-3 text-sm font-bold text-ink case-ui tracking-ui">{t("shared.email")}</th>
                <th className="text-left px-4 py-3 text-sm font-bold text-ink case-ui tracking-ui">{t("fields.role")}</th>
                <th className="text-left px-4 py-3 text-sm font-bold text-ink case-ui tracking-ui">{t("fields.teams")}</th>
                {isAdmin && (
                  <>
                    <th className="text-left px-4 py-3 text-sm font-bold text-ink case-ui tracking-ui">{t("manage.status")}</th>
                    <th className="text-right px-4 py-3 text-sm font-bold text-ink case-ui tracking-ui">{t("fields.actions")}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y-ui divide-line">
              {shown.map((user) => (
                <tr key={user.id} className="hover:bg-muted/50 bg-white">
                  <td className="px-4 py-3 font-medium">{user.name}</td>
                  <td className="px-4 py-3 text-gray-700">{user.email}</td>
                  <td className="px-4 py-3">
                    <RoleBadge user={user} />
                  </td>
                  <td className="px-4 py-3 text-gray-700 text-sm">{teamsText(t, user)}</td>
                  {isAdmin && (
                    <>
                      <td className="px-4 py-3">
                        <StatusBadge user={user} />
                      </td>
                      <td className="px-4 py-3">{renderActions(user, "justify-end")}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  return (
    <div>
      <PageHeader
        title={t("manage.nav.users")}
        description={!isAdmin && t("manage.users.description")}
        actions={
          isAdmin && (
            <Link href="/manage/users/new">
              <Button>{t("manage.users.new")}</Button>
            </Link>
          )
        }
      />

      <div role="search" className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m16.5 16.5 4.5 4.5" />
          </svg>
          <Input
            id="user-search"
            type="search"
            className="pl-10"
            aria-label={t("manage.users.search")}
            placeholder={t("manage.users.search")}
            value={filter.search}
            onChange={(e) => updateFilter({ search: e.target.value })}
          />
        </div>
        <div className="sm:w-48">
          <Select
            id="user-role"
            className={FILTER_HEIGHT}
            aria-label={t("fields.role")}
            placeholder={t("manage.users.allRoles")}
            // Experts see no volunteers here
            options={ROLES.filter((role) => isAdmin || role !== "VOLUNTEER").map((role) => ({ value: role, label: t(`enums.role.${role}`) }))}
            value={filter.role}
            onChange={(e) => updateFilter({ role: e.target.value })}
          />
        </div>
        {/* Experts see only active people */}
        {isAdmin && (
          <div className="sm:w-48">
            <Select
              id="user-status"
              className={FILTER_HEIGHT}
              aria-label={t("manage.status")}
              placeholder={t("manage.users.allStatuses")}
              options={STATUSES.map((status) => ({ value: status, label: t(`enums.accountStatus.${status}`) }))}
              value={filter.status}
              onChange={(e) => updateFilter({ status: e.target.value })}
            />
          </div>
        )}
      </div>

      {loading ? <div className="text-gray-500">{t("manage.users.loading")}</div> : renderList()}

      <Dialog
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        title={t("manage.users.removeTitle")}
      >
        {actionCount === 0 ? (
          <p className="mb-6 text-gray-700">
            {t("manage.users.removeText", { name: removeTarget?.name ?? "" })}
          </p>
        ) : (
          <p className="mb-6 text-gray-700">
            {t("manage.users.removeWithActions", { name: removeTarget?.name ?? "", count: actionCount })}
          </p>
        )}
        <p className="mb-6 text-sm text-gray-600">
          {t(removeTarget && !isStaff(removeTarget) ? "manage.users.volunteerSignups" : "manage.users.contactStays")}
        </p>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="secondary" onClick={() => setRemoveTarget(null)}>
            {t("common.cancel")}
          </Button>
          <Button variant="danger" onClick={confirmRemoval} disabled={removing}>
            {removing ? t("manage.users.removing") : t("manage.users.remove")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
