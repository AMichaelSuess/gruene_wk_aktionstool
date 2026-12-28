"use client";

import type { Translate } from "@/i18n/messages";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { useSession } from "next-auth/react";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import { toast } from "@/components/ui/Toaster";
import PageHeader from "@/components/PageHeader";
import { readJson, type AdminUser, type ErrorBody, type TeamMember } from "@/lib/api";
import { useLabels } from "@/components/useLabels";
import { useTranslations } from "next-intl";

// Experts get the members of their teams, admins every user with more fields
type User = TeamMember | AdminUser;

type Group = "staff" | "volunteers";
const GROUPS: Group[] = ["staff", "volunteers"];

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
      {t(user.active ? "active" : "inactive")}
    </Badge>
  );
}

export default function UsersPage() {
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  // Experts only see the members of their teams here, without editing
  const { data: session } = useSession();
  const isAdmin = session?.user.role === "ADMIN";
  const [group, setGroup] = useState<Group>("staff");
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let current = true;
    fetch(group === "staff" ? "/api/users" : "/api/users?group=volunteers")
      .then((r) => readJson<User[]>(r))
      .then((data) => {
        // Not the answer for a filter that is no longer selected
        if (!current) return;
        setUsers(data);
        setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [group]);

  function showGroup(next: Group) {
    if (next === group) return;
    setLoading(true);
    setGroup(next);
  }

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

  async function confirmDelete() {
    if (!deleteTarget) return;
    const { id, name } = deleteTarget;
    setDeleting(true);
    const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
    setDeleting(false);
    setDeleteTarget(null);
    if (!res.ok) {
      const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
      toast.error(apiErrorText(data, t("manage.users.deleteFailed")));
      return;
    }
    // Anonymized accounts no longer appear in the list
    setUsers((prev) => prev.filter((u) => u.id !== id));
    toast.success(t("manage.users.deleted", { name }));
  }

  const actionCount = deleteTarget && "_count" in deleteTarget ? deleteTarget._count.actions : 0;

  function renderActions(user: User, align: string) {
    return (
      <div className={`flex flex-wrap gap-2 ${align}`}>
        <Link href={`/manage/users/${user.id}`}>
          <Button variant="outline" size="sm">{t("manage.edit")}</Button>
        </Link>
        {/* Deactivating or deleting yourself locks you out */}
        {user.id !== session?.user.id && (
          <>
            <Button variant="outline" size="sm" onClick={() => toggleActive(user)}>
              {user.active ? t("manage.users.deactivate") : t("manage.users.activate")}
            </Button>
            <Button variant="danger" size="sm" onClick={() => setDeleteTarget(user)}>
              {t("manage.delete")}
            </Button>
          </>
        )}
      </div>
    );
  }

  function renderList() {
    if (users.length === 0) {
      return (
        <p className="text-gray-600">
          {group === "volunteers" ? t("manage.users.noVolunteers") : t("manage.users.none")}
        </p>
      );
    }
    return (
      <>
        {/* Cards up to 1280px: next to the sidebar the table is otherwise too wide
            and the email or buttons would be cut off */}
        <div className="xl:hidden grid grid-cols-1 md:grid-cols-2 gap-4">
          {users.map((user) => (
            <div key={user.id} className="bg-white rounded-card border-ui border-line p-4 shadow-ui">
              <div className="font-medium">{user.name}</div>
              <div className="text-sm text-gray-700 break-all">{user.email}</div>
              <div className="flex flex-wrap gap-2 mt-2">
                <RoleBadge user={user} />
                {isAdmin && <StatusBadge user={user} />}
              </div>
              {group === "staff" && (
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
              {users.map((user) => (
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

      {isAdmin && (
        <div role="group" aria-label={t("manage.users.whom")} className="flex flex-wrap gap-2 mb-4">
          {GROUPS.map((value) => (
            <Button
              key={value}
              size="sm"
              variant={group === value ? "primary" : "secondary"}
              aria-pressed={group === value}
              onClick={() => showGroup(value)}
            >
              {t(`manage.users.${value}`)}
            </Button>
          ))}
        </div>
      )}

      {loading ? <div className="text-gray-500">{t("manage.users.loading")}</div> : renderList()}

      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t("manage.users.delete")}
      >
        {actionCount === 0 ? (
          <p className="mb-6 text-gray-700">
            {t("manage.deleteText", { name: deleteTarget?.name ?? "" })}
          </p>
        ) : (
          <p className="mb-6 text-gray-700">
            {t("manage.users.deleteWithActions", { name: deleteTarget?.name ?? "", count: actionCount })}
          </p>
        )}
        <p className="mb-6 text-sm text-gray-600">
          {group === "volunteers"
            ? t("manage.users.volunteerSignups")
            : t("manage.users.contactStays")}
        </p>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            {t("common.cancel")}
          </Button>
          <Button variant="danger" onClick={confirmDelete} disabled={deleting}>
            {deleting ? t("manage.users.deleting") : t("manage.deletePermanently")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
