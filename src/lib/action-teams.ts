import type { Session } from "next-auth";
import { prisma } from "@/lib/db";

/**
 * Team assignment of actions. An action can belong to several teams
 * (e.g. topic team "Flyern" + local team "Ost"). Every member of an
 * assigned team has access, as does the person who created the action.
 */

// Prisma include that loads the teams of an action as { team: { id, name } }[]
export const TEAMS_INCLUDE = {
  select: { team: { select: { id: true, name: true } } },
} as const;

interface WithTeamRelation {
  teams: { team: { id: string; name: string } }[];
}

// { teams: [{ team: {...} }] } → { teams: [{ id, name }] } for API responses
export function flattenTeams<T extends WithTeamRelation>(
  action: T
): Omit<T, "teams"> & { teams: { id: string; name: string }[] } {
  return { ...action, teams: action.teams.map((t) => t.team) };
}

/**
 * Prisma where for actions an EXPERT may see and edit: actions of one of
 * their teams or ones they created.
 */
export function expertActionWhere(user: Session["user"]) {
  const teamIds = user.teamIds ?? [];
  return {
    OR: [
      ...(teamIds.length > 0 ? [{ teams: { some: { teamId: { in: teamIds } } } }] : []),
      { createdById: user.id },
    ],
  };
}

export function hasActionAccess(
  user: Session["user"],
  action: { createdById: string; teams: { teamId: string }[] }
): boolean {
  if (user.role === "ADMIN") return true;
  if (action.createdById === user.id) return true;
  const teamIds = user.teamIds ?? [];
  return action.teams.some((t) => teamIds.includes(t.teamId));
}

/**
 * Rule against locking yourself out: whoever edits a foreign action (not
 * created by them) must keep at least one of their own teams assigned.
 */
export function keepsOwnTeam(
  user: Session["user"],
  action: { createdById: string },
  newTeamIds: string[]
): boolean {
  if (user.role === "ADMIN") return true;
  if (action.createdById === user.id) return true;
  const teamIds = user.teamIds ?? [];
  return newTeamIds.some((id) => teamIds.includes(id));
}

/**
 * Whoever edits a foreign action (not created by them) may only remove their
 * own teams. Otherwise one team could throw another out of a shared action
 * and take away its access to the signups.
 */
export function removesForeignTeam(
  user: Session["user"],
  action: { createdById: string; teams: { teamId: string }[] },
  newTeamIds: string[]
): boolean {
  if (user.role === "ADMIN") return false;
  if (action.createdById === user.id) return false;
  const teamIds = user.teamIds ?? [];
  return action.teams.some((t) => !newTeamIds.includes(t.teamId) && !teamIds.includes(t.teamId));
}

// Checks whether all IDs belong to existing teams
export async function teamsExist(teamIds: string[]): Promise<boolean> {
  if (teamIds.length === 0) return true;
  const count = await prisma.team.count({ where: { id: { in: teamIds } } });
  return count === teamIds.length;
}

// Removes duplicates and empty values
export function normalizeTeamIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((v): v is string => typeof v === "string" && v.length > 0))];
}
