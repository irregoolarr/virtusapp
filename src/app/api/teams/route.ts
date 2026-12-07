import { created, parseBody, route } from "@/server/http";
import { createTeam, listTeams } from "@/server/services/teams";
import { teamSchema } from "@/shared/schemas";

export const GET = route("users:read", async () => ({ items: await listTeams() }));

export const POST = route("users:manage", async ({ req }) => {
  const input = await parseBody(req, teamSchema, "Invalid team");
  return created({ item: await createTeam(input) });
});
