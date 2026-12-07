import { badRequest, idParam, parseBody, route } from "@/server/http";
import { deleteCategory, renameCategory } from "@/server/services/solutions";
import { solutionCategorySchema } from "@/shared/schemas";

function categoryParam(params: Record<string, string>): number {
  const n = Number(params.categoryId);
  if (!Number.isInteger(n) || n <= 0) throw badRequest("Invalid category ID");
  return n;
}

export const PATCH = route("products:write", async ({ req, params }) => {
  const { name } = await parseBody(req, solutionCategorySchema, "Invalid category");
  return { item: await renameCategory(idParam(params), categoryParam(params), name) };
});

export const DELETE = route("products:write", async ({ params }) => ({
  item: await deleteCategory(idParam(params), categoryParam(params)),
}));
