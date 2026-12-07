import { idParam, parseBody, route } from "@/server/http";
import { deleteTeam, updateTeam } from "@/server/services/teams";
import { teamSchema } from "@/shared/schemas";

export const PATCH = route("users:manage", async ({ req, params }) => {
  const input = await parseBody(req, teamSchema.partial(), "Invalid team update");
  return { item: await updateTeam(idParam(params), input) };
});

/** Members of a deleted team stay, without a team. */
export const DELETE = route("users:manage", async ({ params }) => {
  await deleteTeam(idParam(params));
  return { ok: true };
});
