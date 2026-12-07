import { created, parseBody, route } from "@/server/http";
import { createSolution, listSolutions } from "@/server/services/solutions";
import { solutionCreateSchema } from "@/shared/schemas";

export const GET = route("products:read", async () => ({ items: await listSolutions() }));

export const POST = route("products:write", async ({ req }) => {
  const input = await parseBody(req, solutionCreateSchema, "Invalid solution");
  return created({ item: await createSolution(input) });
});
