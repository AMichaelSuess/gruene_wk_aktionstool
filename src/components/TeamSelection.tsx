"use client";

import { useTranslations } from "next-intl";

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
    <fieldset className="w-full">
      <legend className="block text-sm font-bold case-ui tracking-ui text-ink mb-1">{t("fields.teams")}</legend>
      <p className="text-sm text-gray-600 mb-2">
        {t("manage.teamSelection.text")}
        {isAdmin && ` ${t("manage.teamSelection.admin")}`}
        {hint && ` ${hint}`}
      </p>
      {teams.length === 0 ? (
        <p className="text-sm text-gray-600">{t("manage.noTeams")}</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {teams.map((team) => (
            <label key={team.id} className="flex items-center gap-2 cursor-pointer py-1">
              <input
                type="checkbox"
                checked={value.includes(team.id)}
                onChange={() => toggle(team.id)}
                className="w-5 h-5 accent-primary cursor-pointer shrink-0"
              />
              <span className="text-ink">
                {team.name}
                {ownTeamIds.includes(team.id) && (
                  <span className="text-sm text-gray-600"> {t("manage.teamSelection.own")}</span>
                )}
              </span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
