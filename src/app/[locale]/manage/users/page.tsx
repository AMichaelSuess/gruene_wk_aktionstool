"use client";

import type { Translate } from "@/i18n/messages";
import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Dialog, { DialogActions } from "@/components/ui/Dialog";
import ListFilter from "@/components/ui/ListFilter";
import { toast } from "@/components/ui/Toaster";
import PageHeader from "@/components/PageHeader";
import { readJson, type AdminUser, type ErrorBody, type TeamMember } from "@/lib/api";
import { useLabels } from "@/components/useLabels";
import { isPlatformAdmin, isStaff } from "@/lib/roles";
import { useTranslations } from "next-intl";
import LoadingText from "@/components/ui/LoadingText";
import ButtonLink from "@/components/ui/ButtonLink";
import Card from "@/components/ui/Card";
import Table, { TableHeading, TableRow } from "@/components/ui/Table";
import EmptyState from "@/components/ui/EmptyState";

// Experts get the members of their teams, admins everyone in the chapter with more fields
type User = TeamMember | AdminUser;

const ROLES = ["VOLUNTEER", "EXPERT", "ADMIN", "PLATFORM_ADMIN"] as const;
const STATUSES = ["active", "inactive"] as const;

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

  function renderActions(user: User, inTable = false) {
    if (user.platformAdmin) {
      // In the table no wider than the buttons of the others, or it takes the space of the other columns
      return <p className={`text-sm text-gray-600 ${inTable ? "ml-auto max-w-56 text-right" : ""}`}>{t("manage.users.platformAdmin")}</p>;
    }
    const isSelf = user.id === session?.user.id;
    return (
      <div className={inTable ? "flex flex-col items-end gap-2" : "flex flex-wrap gap-2"}>
        {/* In the table these two never wrap, which keeps the column wide enough for them */}
        <div className={inTable ? "flex gap-2" : "contents"}>
          <ButtonLink href={`/manage/users/${user.id}`} variant="outline" size="sm">{t("manage.edit")}</ButtonLink>
          {/* Deactivating or removing yourself locks you out */}
          {!isSelf && (
            <Button variant="outline" size="sm" onClick={() => toggleActive(user)}>
              {user.active ? t("manage.users.deactivate") : t("manage.users.activate")}
            </Button>
          )}
        </div>
        {!isSelf && (
          <Button variant="danger" size="sm" onClick={() => setRemoveTarget(user)}>
            {t("manage.users.remove")}
          </Button>
        )}
      </div>
    );
  }

  function renderList() {
    if (shown.length === 0) return <EmptyState title={t("manage.users.noMatch")} />;
    return (
      <>
        {/* Cards up to 1280px: next to the sidebar the table is otherwise too wide
            and the email or buttons would be cut off */}
        <div className="xl:hidden grid grid-cols-1 md:grid-cols-2 gap-4">
          {shown.map((user) => (
            <Card key={user.id} size="sm">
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
              {isAdmin && <div className="mt-3">{renderActions(user)}</div>}
            </Card>
          ))}
        </div>

        {/* Wide screens: table */}
        <Table
          className="hidden xl:block"
          head={
            <>
                <TableHeading>{t("fields.name")}</TableHeading>
                <TableHeading>{t("fields.role")}</TableHeading>
                <TableHeading>{t("fields.teams")}</TableHeading>
                {isAdmin && (
                  <>
                    <TableHeading>{t("manage.status")}</TableHeading>
                    <TableHeading align="right">{t("fields.actions")}</TableHeading>
                  </>
                )}
            </>
          }
        >
              {shown.map((user) => (
                <TableRow key={user.id}>
                  <td>
                    <div className="min-w-52">
                      <div className="font-medium">{user.name}</div>
                      <div className="text-sm text-gray-700 wrap-anywhere">{user.email}</div>
                    </div>
                  </td>
                  <td>
                    <RoleBadge user={user} />
                  </td>
                  <td className="text-gray-700 text-sm">{teamsText(t, user)}</td>
                  {isAdmin && (
                    <>
                      <td>
                        <StatusBadge user={user} />
                      </td>
                      <td>{renderActions(user, true)}</td>
                    </>
                  )}
                </TableRow>
              ))}
        </Table>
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
            <ButtonLink href="/manage/users/new">{t("manage.users.new")}</ButtonLink>
          )
        }
      />

      <div className="mb-4">
        <ListFilter
          search={{ id: "user-search", label: t("manage.users.search"), value: filter.search, onChange: (search) => updateFilter({ search }) }}
          selects={[
            {
              id: "user-role",
              label: t("fields.role"),
              all: t("manage.users.allRoles"),
              // Experts see no volunteers here
              options: ROLES.filter((role) => isAdmin || role !== "VOLUNTEER").map((role) => ({ value: role, label: t(`enums.role.${role}`) })),
              value: filter.role,
              onChange: (role: string) => updateFilter({ role }),
            },
            // Experts see only active people
            ...(isAdmin
              ? [
                  {
                    id: "user-status",
                    label: t("manage.status"),
                    all: t("manage.users.allStatuses"),
                    options: STATUSES.map((status) => ({ value: status, label: t(`enums.accountStatus.${status}`) })),
                    value: filter.status,
                    onChange: (status: string) => updateFilter({ status }),
                  },
                ]
              : []),
          ]}
        />
      </div>

      {loading ? <LoadingText>{t("manage.users.loading")}</LoadingText> : renderList()}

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
        <DialogActions>
          <Button variant="secondary" onClick={() => setRemoveTarget(null)}>
            {t("common.cancel")}
          </Button>
          <Button variant="danger" onClick={confirmRemoval} disabled={removing}>
            {removing ? t("manage.users.removing") : t("manage.users.remove")}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
