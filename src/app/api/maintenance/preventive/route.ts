import { route } from "@/server/http";
import { runScheduledChecksQuietly } from "@/server/services/monitoring";
import { listPreventive } from "@/server/services/preventive";

// Visits are planned from the Service Number's PM amount (Preventive records), never created by hand.
export const GET = route("maintenance:read", async () => {
  await runScheduledChecksQuietly();
  return { items: await listPreventive() };
});
