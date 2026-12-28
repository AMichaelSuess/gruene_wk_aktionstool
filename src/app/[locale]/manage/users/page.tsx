"use client";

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
const GROUPS: { value: Group; label: string }[] = [
  { value: "staff", label: "Expert*innen und Admins" },
  { value: "volunteers", label: "Freiwillige" },
];

// Admins have access to all teams through their role
function teamsText(user: User) {
  if (user.role === "ADMIN") return "Alle Teams";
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
      toast.error(apiErrorText(data, "Der Status konnte nicht geändert werden."));
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, active: !u.active } : u)));
    toast.success(`${user.name} wurde ${user.active ? "deaktiviert" : "aktiviert"}.`);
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
      toast.error(apiErrorText(data, "Die Person konnte nicht gelöscht werden."));
      return;
    }
    // Anonymized accounts no longer appear in the list
    setUsers((prev) => prev.filter((u) => u.id !== id));
    toast.success(`${name} wurde gelöscht.`);
  }

  const actionCount = deleteTarget && "_count" in deleteTarget ? deleteTarget._count.actions : 0;

  function renderActions(user: User, align: string) {
    return (
      <div className={`flex flex-wrap gap-2 ${align}`}>
        <Link href={`/manage/users/${user.id}`}>
          <Button variant="outline" size="sm">Bearbeiten</Button>
        </Link>
        {/* Deactivating or deleting yourself locks you out */}
        {user.id !== session?.user.id && (
          <>
            <Button variant="outline" size="sm" onClick={() => toggleActive(user)}>
              {user.active ? "Deaktivieren" : "Aktivieren"}
            </Button>
            <Button variant="danger" size="sm" onClick={() => setDeleteTarget(user)}>
              Löschen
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
          {group === "volunteers" ? "Noch niemand hat ein Konto als Freiwillige*r." : "Keine Benutzer*innen vorhanden."}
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
                  <span className="font-bold">Teams:</span> {teamsText(user)}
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
                <th className="text-left px-4 py-3 text-sm font-bold text-ink case-ui tracking-ui">Name</th>
                <th className="text-left px-4 py-3 text-sm font-bold text-ink case-ui tracking-ui">E-Mail</th>
                <th className="text-left px-4 py-3 text-sm font-bold text-ink case-ui tracking-ui">Rolle</th>
                <th className="text-left px-4 py-3 text-sm font-bold text-ink case-ui tracking-ui">Teams</th>
                {isAdmin && (
                  <>
                    <th className="text-left px-4 py-3 text-sm font-bold text-ink case-ui tracking-ui">Status</th>
                    <th className="text-right px-4 py-3 text-sm font-bold text-ink case-ui tracking-ui">Aktionen</th>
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
                  <td className="px-4 py-3 text-gray-700 text-sm">{teamsText(user)}</td>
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
        title="Benutzer*innen"
        description={!isAdmin && "Die Mitglieder deiner Teams und die Admins."}
        actions={
          isAdmin && (
            <Link href="/manage/users/new">
              <Button>Neue*r Benutzer*in</Button>
            </Link>
          )
        }
      />

      {isAdmin && (
        <div role="group" aria-label="Wen möchtest du sehen?" className="flex flex-wrap gap-2 mb-4">
          {GROUPS.map(({ value, label }) => (
            <Button
              key={value}
              size="sm"
              variant={group === value ? "primary" : "secondary"}
              aria-pressed={group === value}
              onClick={() => showGroup(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      )}

      {loading ? <div className="text-gray-500">Lade Benutzer*innen...</div> : renderList()}

      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Benutzer*in löschen"
      >
        {actionCount === 0 ? (
          <p className="mb-6 text-gray-700">
            &bdquo;{deleteTarget?.name}&ldquo; wird endgültig gelöscht. Das kann nicht rückgängig
            gemacht werden.
          </p>
        ) : (
          <p className="mb-6 text-gray-700">
            &bdquo;{deleteTarget?.name}&ldquo; hat {actionCount}{" "}
            {actionCount === 1 ? "Aktion angelegt. Diese bleibt" : "Aktionen angelegt. Diese bleiben"}{" "}
            erhalten. Name,
            E-Mail-Adresse und Passwort werden gelöscht, die Person wird aus allen Teams entfernt
            und kann sich nicht mehr anmelden. Das kann nicht rückgängig gemacht werden.
          </p>
        )}
        <p className="mb-6 text-sm text-gray-600">
          {group === "volunteers"
            ? "Anmeldungen der Person für Aktionen bleiben bestehen. Du kannst sie bei der jeweiligen Aktion löschen."
            : "Ist die Person bei Aktionen als Ansprechperson eingetragen, bleiben diese Kontaktdaten stehen. Bitte bei den Aktionen selbst ändern."}
        </p>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Abbrechen
          </Button>
          <Button variant="danger" onClick={confirmDelete} disabled={deleting}>
            {deleting ? "Wird gelöscht..." : "Endgültig löschen"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
