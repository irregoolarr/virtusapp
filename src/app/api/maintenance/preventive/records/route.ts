import { route } from "@/server/http";
import { listPreventiveRecords } from "@/server/services/maintenanceRecords";
import { runScheduledChecksQuietly } from "@/server/services/monitoring";

/** Preventive records: one per Service Number that includes Preventive. */
export const GET = route("maintenance:read", async () => {
  await runScheduledChecksQuietly();
  return { items: await listPreventiveRecords() };
});
