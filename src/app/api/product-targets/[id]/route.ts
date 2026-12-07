import { idParam, parseBody, route } from "@/server/http";
import { deleteTarget, updateTarget } from "@/server/services/productTargets";
import { productTargetSchema } from "@/shared/schemas";

export const PUT = route("products:write", async ({ req, params }) => {
  const input = await parseBody(req, productTargetSchema, "Invalid target");
  return { item: await updateTarget(idParam(params), input) };
});

export const DELETE = route("products:write", async ({ params }) => {
  await deleteTarget(idParam(params));
  return { ok: true };
});
