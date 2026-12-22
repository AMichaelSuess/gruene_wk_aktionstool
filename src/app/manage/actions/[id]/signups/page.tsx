"use client";

import { useEffect, useState, use } from "react";
import Button from "@/components/ui/Button";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import Dialog from "@/components/ui/Dialog";
import { toast } from "@/components/ui/Toaster";
import PageHeader from "@/components/PageHeader";
import { readJson, type ActionDetail, type ActionSignup, type PublicActionDetail } from "@/lib/api";

type Signup = ActionSignup;
type Action = ActionDetail | PublicActionDetail;

export default function SignupsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [signups, setSignups] = useState<Signup[]>([]);
  const [action, setAction] = useState<Action | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<Signup | null>(null);

  useEffect(() => {
    Promise.all([
      fetch(`/api/actions/${id}/signups`).then((r) => readJson<Signup[]>(r)),
      fetch(`/api/actions/${id}`).then((r) => readJson<Action>(r)),
    ]).then(([sig, act]) => {
      setSignups(sig);
      setAction(act);
      setLoading(false);
    });
  }, [id]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    const signupId = deleteTarget.id;
    setDeleteTarget(null);
    const res = await fetch(`/api/actions/${id}/signups/${signupId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setSignups((prev) => prev.filter((a) => a.id !== signupId));
      toast.success("Die Anmeldung wurde gelöscht.");
    } else {
      toast.error("Die Anmeldung konnte nicht gelöscht werden.");
    }
  }

  function downloadExport(format: "xlsx" | "txt") {
    window.open(`/api/signups/export?actionId=${id}&format=${format}`, "_blank");
  }

  if (loading) {
    return <div className="text-gray-500">Lade Anmeldungen...</div>;
  }

  return (
    <div>
      <PageHeader
        title="Anmeldungen"
        description={action?.title}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => downloadExport("xlsx")}>
              Excel-Export
            </Button>
            <Button variant="outline" size="sm" onClick={() => downloadExport("txt")}>
              TXT (Signal)
            </Button>
          </>
        }
      />

      {signups.length === 0 ? (
        <Card>
          <p className="text-gray-500 text-center py-8">Noch keine Anmeldungen.</p>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{signups.length} Anmeldung{signups.length !== 1 ? "en" : ""}</CardTitle>
          </CardHeader>
          {/* Mobile: stacked cards */}
          <div className="block md:hidden divide-y divide-gray-100">
            {signups.map((a) => (
              <div key={a.id} className="py-3">
                <div className="font-medium">{a.firstName} {a.lastName}</div>
                <div className="text-sm text-gray-600 break-all">{a.email}</div>
                {a.phone && <div className="text-sm text-gray-600">{a.phone}</div>}
                {a.signalName && <div className="text-sm text-gray-600">Signal: {a.signalName}</div>}
                <Button variant="danger" size="sm" className="mt-2" onClick={() => setDeleteTarget(a)}>
                  Löschen
                </Button>
              </div>
            ))}
          </div>
          {/* Desktop: table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-2 text-sm font-bold text-gray-600">Name</th>
                  <th className="text-left py-2 text-sm font-bold text-gray-600">E-Mail</th>
                  <th className="text-left py-2 text-sm font-bold text-gray-600">Telefon</th>
                  <th className="text-left py-2 text-sm font-bold text-gray-600">Signal</th>
                  <th className="text-right py-2 text-sm font-bold text-gray-600">Aktionen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {signups.map((a) => (
                  <tr key={a.id} className="hover:bg-gray-50">
                    <td className="py-2 font-medium">
                      {a.firstName} {a.lastName}
                    </td>
                    <td className="py-2 text-gray-600">{a.email}</td>
                    <td className="py-2 text-gray-600">{a.phone || "–"}</td>
                    <td className="py-2 text-gray-600">{a.signalName || "–"}</td>
                    <td className="py-2 text-right">
                      <Button variant="danger" size="sm" onClick={() => setDeleteTarget(a)}>
                        Löschen
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Anmeldung löschen"
      >
        <p className="mb-6 text-gray-700">
          Die Anmeldung von &bdquo;{deleteTarget?.firstName} {deleteTarget?.lastName}&ldquo; wird
          endgültig gelöscht. Die Person wird darüber nicht per E-Mail benachrichtigt.
        </p>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Abbrechen
          </Button>
          <Button variant="danger" onClick={confirmDelete}>
            Anmeldung löschen
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
