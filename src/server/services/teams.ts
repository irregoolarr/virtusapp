// Team page → Teams: the teams users are assigned to (Team Assigned).
import { asc, eq } from "drizzle-orm";
import { db, teams, users } from "@/db";
import { ApiError, definedFields, notFound, serialize } from "@/server/http";
import { teamSchema } from "@/shared/schemas";
import type { TeamItem } from "@/shared/types";
import type { z } from "zod";

type TeamInput = z.output<typeof teamSchema>;

function duplicateName(err: unknown, name: string | undefined): unknown {
  const e = err as { code?: string; cause?: { code?: string } };
  return (e?.code ?? e?.cause?.code) === "23505" ? new ApiError(409, `Team ${name ?? ""} already exists`) : err;
}

export async function listTeams(): Promise<TeamItem[]> {
  const [rows, members] = await Promise.all([
    db.select().from(teams).orderBy(asc(teams.name)),
    db.select({ id: users.id, name: users.name, teamId: users.teamId }).from(users).orderBy(asc(users.name)),
  ]);
  return rows.map((t) =>
    serialize({ ...t, members: members.filter((m) => m.teamId === t.id).map(({ id, name }) => ({ id, name })) })
  );
}

async function getTeam(id: number): Promise<TeamItem> {
  const item = (await listTeams()).find((t) => t.id === id);
  if (!item) throw notFound("Team not found");
  return item;
}

export async function createTeam(d: TeamInput): Promise<TeamItem> {
  const [created] = await db
    .insert(teams)
    .values({ name: d.name, description: d.description })
    .returning()
    .catch((err) => {
      throw duplicateName(err, d.name);
    });
  return getTeam(created.id);
}

export async function updateTeam(id: number, d: Partial<TeamInput>): Promise<TeamItem> {
  const [updated] = await db
    .update(teams)
    .set({ updatedAt: new Date(), ...definedFields(d, ["name", "description"] as const) })
    .where(eq(teams.id, id))
    .returning()
    .catch((err) => {
      throw duplicateName(err, d.name);
    });
  if (!updated) throw notFound("Team not found");
  return getTeam(id);
}

/** Deletes the team; its members stay, without a team. */
export async function deleteTeam(id: number): Promise<void> {
  const deleted = await db.delete(teams).where(eq(teams.id, id)).returning({ id: teams.id });
  if (!deleted.length) throw notFound("Team not found");
}
