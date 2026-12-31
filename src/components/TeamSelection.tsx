"use client";

import { useTranslations } from "next-intl";
import Checkbox from "@/components/ui/Checkbox";
import FieldGroup from "@/components/ui/FieldGroup";

interface Team {
  id: string;
  name: string;
}

interface TeamSelectionProps {
  teams: Team[];
  value: string[];
  onChange: (teamIds: string[]) => void;
  // Teams of the logged-in person; marked as "dein Team"
  ownTeamIds?: string[];
  isAdmin?: boolean;
  hint?: string;
}

// Multiple selection of an action's teams (e.g. a topic team plus a local team)
export default function TeamSelection({
  teams,
  value,
  onChange,
  ownTeamIds = [],
  isAdmin = false,
  hint,
}: TeamSelectionProps) {
  const t = useTranslations();
  function toggle(teamId: string) {
    onChange(value.includes(teamId) ? value.filter((id) => id !== teamId) : [...value, teamId]);
  }

  return (
    <FieldGroup
      label={t("fields.teams")}
      hint={
        <>
          {t("manage.teamSelection.text")}
          {isAdmin && ` ${t("manage.teamSelection.admin")}`}
          {hint && ` ${hint}`}
        </>
      }
    >
      {teams.length === 0 ? (
        <p className="text-sm text-gray-600">{t("manage.noTeams")}</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
          {teams.map((team) => (
            <Checkbox
              key={team.id}
              label={
                <>
                  {team.name}
                  {ownTeamIds.includes(team.id) && (
                    <span className="text-gray-600"> {t("manage.teamSelection.own")}</span>
                  )}
                </>
              }
              checked={value.includes(team.id)}
              onChange={() => toggle(team.id)}
            />
          ))}
        </div>
      )}
    </FieldGroup>
  );
}
