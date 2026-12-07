import { idParam, parseBody, route } from "@/server/http";
import { getCmReport, saveCmReportDraft } from "@/server/services/cmReports";
import { cmReportSaveSchema } from "@/shared/cmReport";

/** The ticket's CM report: saved draft (or null) plus values to pre-fill a new one. */
export const GET = route("maintenance:read", async ({ params, user }) => getCmReport(idParam(params), user));

/** Save the draft while it is being filled in. */
export const PUT = route("maintenance:write", async ({ req, params }) => {
  const { data } = await parseBody(req, cmReportSaveSchema, "Invalid report data");
  return saveCmReportDraft(idParam(params), data);
});
