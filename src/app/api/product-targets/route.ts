import { created, parseBody, route } from "@/server/http";
import { createTarget, listTargets } from "@/server/services/productTargets";
import { productTargetSchema } from "@/shared/schemas";

/** Every product's targets with their achievement (Products & Solutions → Targets). */
export const GET = route("products:read", async () => ({ items: await listTargets() }));

export const POST = route("products:write", async ({ req }) => {
  const input = await parseBody(req, productTargetSchema, "Invalid target");
  return created({ item: await createTarget(input) });
});
