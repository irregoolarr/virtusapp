import { idParam, parseBody, route } from "@/server/http";
import { deleteSolution, updateSolution } from "@/server/services/solutions";
import { solutionCreateSchema } from "@/shared/schemas";

export const PATCH = route("products:write", async ({ req, params }) => {
  const input = await parseBody(req, solutionCreateSchema.partial(), "Invalid solution update");
  return { item: await updateSolution(idParam(params), input) };
});

export const DELETE = route("products:delete", async ({ params, user }) => {
  await deleteSolution(idParam(params), user.id);
  return { ok: true };
});
