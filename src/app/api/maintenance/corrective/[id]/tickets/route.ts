import { idParam, parseBody, route } from "@/server/http";
import { updateTicketsUsed } from "@/server/services/corrective";
import { correctiveTicketsSchema } from "@/shared/schemas";

/** Update Ticket: how many CM tickets the problem uses, and why. */
export const POST = route("maintenance:write", async ({ req, params, user }) => {
  const input = await parseBody(req, correctiveTicketsSchema);
  return { item: await updateTicketsUsed(idParam(params), input, user.id) };
});
