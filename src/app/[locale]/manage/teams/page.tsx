"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import Dialog, { DialogActions } from "@/components/ui/Dialog";
import { useLabels } from "@/components/useLabels";
import { toast } from "@/components/ui/Toaster";
import { readJson, type AdminTeam, type ErrorBody } from "@/lib/api";
import PageHeader from "@/components/PageHeader";
import LoadingText from "@/components/ui/LoadingText";
import ButtonLink from "@/components/ui/ButtonLink";
import Card from "@/components/ui/Card";

type Team = AdminTeam;

export default function TeamsPage() {
  const t = useTranslations();
  const { apiErrorText } = useErrorText();
  const { formatDistrictWithLabel } = useLabels();
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);

  useEffect(() => {
    fetch("/api/teams")
      .then((r) => readJson<Team[]>(r))
      .then((data) => {
        setTeams(data);
        setLoading(false);
      });
  }, []);

  async function confirmDelete() {
    if (!deleteTarget) return;
    const { id, name } = deleteTarget;
    setDeleteTarget(null);
    const res = await fetch(`/api/teams/${id}`, { method: "DELETE" });
    if (res.ok) {
      setTeams((prev) => prev.filter((t) => t.id !== id));
      toast.success(t("manage.deleted", { name }));
    } else {
      const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
      toast.error(apiErrorText(data, t("manage.teams.deleteFailed")));
    }
  }

  /** "2 Mitglieder und 1 Aktion", without what the team has none of */
  function contentsText({ members, actions }: Team["_count"]): string {
    const memberCount = t("manage.teams.memberCount", { count: members });
    const actionCount = t("manage.teams.actionCount", { count: actions });
    if (members > 0 && actions > 0) return t("manage.teams.and", { first: memberCount, second: actionCount });
    return members > 0 ? memberCount : actionCount;
  }

  if (loading) {
    return <LoadingText>{t("manage.teams.loading")}</LoadingText>;
  }

  return (
    <div>
      <PageHeader
        title={t("fields.teams")}
        actions={
          <ButtonLink href="/manage/teams/new">{t("manage.teams.new")}</ButtonLink>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {teams.map((team) => (
          <Card key={team.id} size="sm">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-headline font-bold text-primary text-lg case-ui tracking-ui">{team.name}</h3>
                <p className="text-sm text-gray-600 mt-1">
                  {team.district
                    ? formatDistrictWithLabel(team.district, "singular")
                    : t("manage.teams.everywhere")}
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <ButtonLink href={`/manage/teams/${team.id}`} variant="outline" size="sm">{t("manage.edit")}</ButtonLink>
                <Button variant="danger" size="sm" onClick={() => setDeleteTarget(team)}>
                  {t("manage.delete")}
                </Button>
              </div>
            </div>
            <div className="flex gap-4 mt-3 text-sm text-gray-700 border-t-ui border-line pt-3">
              <span>👤 {t("manage.teams.members", { count: team._count.members })}</span>
              <span>📋 {t("manage.actionsCount", { count: team._count.actions })}</span>
            </div>
          </Card>
        ))}
      </div>

      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t("manage.teams.delete")}
      >
        {deleteTarget && (deleteTarget._count.members > 0 || deleteTarget._count.actions > 0) ? (
          // The API then refuses the deletion; better to explain up front than to show an error
          <>
            <p className="mb-6 text-gray-700">
              {t("manage.teams.notYet", { name: deleteTarget.name, parts: contentsText(deleteTarget._count) })}
            </p>
            <DialogActions>
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
                {t("common.close")}
              </Button>
            </DialogActions>
          </>
        ) : (
          <>
            <p className="mb-6 text-gray-700">
              {t("manage.deleteText", { name: deleteTarget?.name ?? "" })}
            </p>
            <DialogActions>
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
                {t("common.cancel")}
              </Button>
              <Button variant="danger" onClick={confirmDelete}>
                {t("manage.teams.delete")}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </div>
  );
}
