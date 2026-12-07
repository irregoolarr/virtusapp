import { created, idParam, parseBody, route } from "@/server/http";
import { addCategory } from "@/server/services/solutions";
import { solutionCategorySchema } from "@/shared/schemas";

/** Add a category to a saved solution; returns the solution with its categories. */
export const POST = route("products:write", async ({ req, params }) => {
  const { name } = await parseBody(req, solutionCategorySchema, "Invalid category");
  return created({ item: await addCategory(idParam(params), name) });
});
