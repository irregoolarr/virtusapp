// How a service_numbers row is presented by the API (used by the service list and by the
// Corrective / Preventive records that show their Service Number).
import type { serviceNumbers } from "@/db";
import { normalizeServiceTypes, serviceStatus } from "@/shared/serviceRules";

export type ServiceRow = typeof serviceNumbers.$inferSelect;

/** Types are never null, the status is worked out from the End Date right now, breakdown fields read as numbers. */
export function presentService<T extends ServiceRow>(row: T) {
  return {
    ...row,
    serviceTypes: normalizeServiceTypes(row.serviceTypes),
    status: serviceStatus(row.endDate),
    installPriceIdr: row.installPriceIdr ?? 0,
    pmPriceIdr: row.pmPriceIdr ?? 0,
    pmCount: row.pmCount ?? 0,
    cmPriceIdr: row.cmPriceIdr ?? 0,
    cmCount: row.cmCount ?? 0,
  };
}
