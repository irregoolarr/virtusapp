import { idParam, route } from "@/server/http";
import { getCorrectiveRecord } from "@/server/services/maintenanceRecords";

/** The record with its Service Number (General Info) and its tabs (CM 1..N). */
export const GET = route("maintenance:read", async ({ params }) => getCorrectiveRecord(idParam(params)));

