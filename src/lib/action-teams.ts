import type { Prisma } from "@prisma/client";
import type { Session } from "next-auth";
import type { ChapterDb } from "@/lib/chapter-db";
import { isAdmin, isStaff } from "@/lib/roles";

/**
 * Team assignment of actions. An action can belong to several teams
 * (e.g. topic team "Flyern" + local team "Ost"). Every expert in an assigned
 * team has access, as does the expert who created the action. Admins have
 * access to all actions, any other role to none, not even to actions they
 * created (e.g. as a former expert).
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
 * Prisma where for the actions a person may see and edit: admins all, experts
 * those of their teams and ones they created, anyone else none.
 */
export function manageableActionWhere(user: Session["user"]): Prisma.ActionWhereInput {
  switch (user.role) {
    case "ADMIN":
      return {};
    case "EXPERT": {
      const teamIds = user.teamIds ?? [];
      return {
        OR: [
          ...(teamIds.length > 0 ? [{ teams: { some: { teamId: { in: teamIds } } } }] : []),
          { createdById: user.id },
        ],
      };
    }
    case "VOLUNTEER":
      return { OR: [] };
    default:
      // A new role in schema.prisma is a compile error here until it is decided
      user.role satisfies never;
      // An empty OR matches nothing. Unlike a condition on `id`, callers don't
      // overwrite it with their own filters.
      return { OR: [] };
  }
}

export function hasActionAccess(
  user: Session["user"],
  action: { createdById: string; teams: { teamId: string }[] }
): boolean {
  if (isAdmin(user)) return true;
  if (!isStaff(user)) return false;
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
  if (isAdmin(user)) return true;
  if (!isStaff(user)) return false;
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
  if (isAdmin(user)) return false;
  if (!isStaff(user)) return true;
  if (action.createdById === user.id) return false;
  const teamIds = user.teamIds ?? [];
  return action.teams.some((t) => !newTeamIds.includes(t.teamId) && !teamIds.includes(t.teamId));
}

// Checks whether all IDs belong to teams of the chapter
export async function teamsExist(db: ChapterDb, teamIds: string[]): Promise<boolean> {
  if (teamIds.length === 0) return true;
  const count = await db.team.count({ where: { id: { in: teamIds } } });
  return count === teamIds.length;
}

// Checks whether the ID belongs to a district of the chapter; none = all districts
export async function districtExists(db: ChapterDb, districtId: string | null | undefined): Promise<boolean> {
  return !districtId || (await db.district.count({ where: { id: districtId } })) === 1;
}

// Removes duplicates and empty values
export function normalizeTeamIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((v): v is string => typeof v === "string" && v.length > 0))];
}
