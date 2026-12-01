import { idParam, parseBody, route } from "@/server/http";
import { getPreventiveRecord, updateRecord } from "@/server/services/maintenanceRecords";
import { maintenanceRecordUpdateSchema } from "@/shared/schemas";

/** The record with its Service Number (General Info) and its tabs (Preventive 1..N). */
export const GET = route("maintenance:read", async ({ params }) => getPreventiveRecord(idParam(params)));

/** General Info: default engineer and notes. */
export const PATCH = route("maintenance:write", async ({ req, params }) => {
  const input = await parseBody(req, maintenanceRecordUpdateSchema, "Invalid record update");
  return updateRecord("preventive", idParam(params), input);
});
