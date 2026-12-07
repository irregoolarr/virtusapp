import { idParam, parseBody, route } from "@/server/http";
import { confirmCmReport } from "@/server/services/cmReports";
import { cmReportConfirmSchema } from "@/shared/cmReport";

/** Everything filled in → generate the PDF, store it and resolve the ticket. */
export const POST = route("maintenance:write", async ({ req, params, user }) => {
  const input = await parseBody(req, cmReportConfirmSchema, "Invalid report data");
  return confirmCmReport(idParam(params), input, user);
});
