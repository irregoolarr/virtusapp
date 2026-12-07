import { idParam, route } from "@/server/http";
import { getPreventiveRecord } from "@/server/services/maintenanceRecords";

/** The record with its Service Number (General Info) and its tabs (Preventive 1..N). */
export const GET = route("maintenance:read", async ({ params }) => getPreventiveRecord(idParam(params)));

