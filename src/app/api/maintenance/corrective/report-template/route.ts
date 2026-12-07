import { route } from "@/server/http";
import { cmReportTemplate } from "@/server/services/cmReports";

/** The CM report editor, loaded into the report page's frame. */
export const GET = route("maintenance:read", async () =>
  new Response(await cmReportTemplate(), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Frame-Options": "SAMEORIGIN",
    },
  })
);
