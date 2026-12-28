"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, use } from "react";
import Button from "@/components/ui/Button";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import Dialog from "@/components/ui/Dialog";
import { toast } from "@/components/ui/Toaster";
import PageHeader from "@/components/PageHeader";
import { readJson, type ActionDetail, type ActionSignup, type PublicActionDetail } from "@/lib/api";
import { downloadPath } from "@/lib/download-locale";

type Signup = ActionSignup;
type Action = ActionDetail | PublicActionDetail;

export default function SignupsPage({ params }: { params: Promise<{ id: string }> }) {
  const locale = useLocale();
  const t = useTranslations();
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
      toast.success(t("manage.actionSignups.deleted"));
    } else {
      toast.error(t("manage.actionSignups.deleteFailed"));
    }
  }

  function downloadExport(format: "xlsx" | "txt") {
    window.open(downloadPath(locale, `/api/signups/export?actionId=${id}&format=${format}`), "_blank");
  }

  if (loading) {
    return <div className="text-gray-500">{t("manage.loadingSignups")}</div>;
  }

  return (
    <div>
      <PageHeader
        title={t("manage.signups")}
        description={action?.title}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => downloadExport("xlsx")}>
              {t("manage.actionSignups.excel")}
            </Button>
            <Button variant="outline" size="sm" onClick={() => downloadExport("txt")}>
              {t("manage.actionSignups.txt")}
            </Button>
          </>
        }
      />

      {signups.length === 0 ? (
        <Card>
          <p className="text-gray-500 text-center py-8">{t("manage.actionSignups.none")}</p>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t("manage.actionSignups.count", { count: signups.length })}</CardTitle>
          </CardHeader>
          {/* Mobile: stacked cards */}
          <div className="block md:hidden divide-y divide-gray-100">
            {signups.map((a) => (
              <div key={a.id} className="py-3">
                <div className="font-medium">{a.firstName} {a.lastName}</div>
                <div className="text-sm text-gray-600 break-all">{a.email}</div>
                {a.phone && <div className="text-sm text-gray-600">{a.phone}</div>}
                {a.signalName && <div className="text-sm text-gray-600">{t("manage.mySignups.signal", { name: a.signalName })}</div>}
                <Button variant="danger" size="sm" className="mt-2" onClick={() => setDeleteTarget(a)}>
                  {t("manage.delete")}
                </Button>
              </div>
            ))}
          </div>
          {/* Desktop: table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-2 text-sm font-bold text-gray-600">{t("fields.name")}</th>
                  <th className="text-left py-2 text-sm font-bold text-gray-600">{t("shared.email")}</th>
                  <th className="text-left py-2 text-sm font-bold text-gray-600">{t("manage.phone")}</th>
                  <th className="text-left py-2 text-sm font-bold text-gray-600">{t("manage.signal")}</th>
                  <th className="text-right py-2 text-sm font-bold text-gray-600">{t("fields.actions")}</th>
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
                  {t("manage.delete")}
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
        title={t("manage.actionSignups.delete")}
      >
        <p className="mb-6 text-gray-700">
          {t("manage.actionSignups.deleteText", {
            name: `${deleteTarget?.firstName ?? ""} ${deleteTarget?.lastName ?? ""}`,
          })}
        </p>
        <div className="flex flex-wrap gap-3 justify-end">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            {t("common.cancel")}
          </Button>
          <Button variant="danger" onClick={confirmDelete}>
            {t("manage.actionSignups.delete")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
