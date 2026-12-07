import { idParam, route } from "@/server/http";
import { getCmReportPdf } from "@/server/services/cmReports";

/** Download the confirmed CM report. */
export const GET = route("maintenance:read", async ({ params }) => {
  const { fileName, bytes } = await getCmReportPdf(idParam(params));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName.replace(/[^\w.-]+/g, "_")}"`,
      "Content-Length": String(bytes.length),
      "Cache-Control": "private, no-store",
    },
  });
});
