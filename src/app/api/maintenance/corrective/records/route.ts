import { route } from "@/server/http";
import { listCorrectiveRecords } from "@/server/services/maintenanceRecords";
import { runScheduledChecksQuietly } from "@/server/services/monitoring";

/** Corrective records: one per Service Number that includes Corrective. */
export const GET = route("maintenance:read", async () => {
  await runScheduledChecksQuietly();
  return { items: await listCorrectiveRecords() };
});
