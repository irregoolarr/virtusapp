// Service-number rules shared by the UI and the server: the status that follows the End Date,
// how the Service Type choices are stored and described, and when the first Preventive visit falls.
import {
  MAINTENANCE_TYPES,
  PM_FREQUENCY_MONTHS,
  SERVICE_EXPIRING_MONTHS,
  SERVICE_TYPES,
  type ServiceStatus,
  type ServiceType,
} from "./constants";

/** `from` plus N calendar months (UTC); the day is clamped to the target month's last day: 31 Aug + 3 → 30 Nov. */
export function addMonthsUtc(from: Date | number, months: number): Date {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

/** A service ending on or before this moment is "Expiring Soon" (or already expired). */
export function expiringHorizon(now: Date | number = Date.now()): Date {
  return addMonthsUtc(now, SERVICE_EXPIRING_MONTHS);
}

/**
 * Status is never chosen by hand:
 *  - Expired       once the End Date is reached
 *  - Expiring Soon when 3 months or less are left to the End Date
 *  - Active        otherwise (every new service starts here)
 */
export function serviceStatus(endDate: Date | string | number, now: Date | number = Date.now()): ServiceStatus {
  const end = new Date(endDate).getTime();
  const at = new Date(now).getTime();
  if (end <= at) return "Expired";
  return end <= expiringHorizon(at).getTime() ? "Expiring Soon" : "Active";
}

/** Known types only, no duplicates, always in the canonical order (also accepts a null column). */
export function normalizeServiceTypes(types: readonly string[] | null | undefined): ServiceType[] {
  const wanted = new Set(types ?? []);
  return SERVICE_TYPES.filter((t) => wanted.has(t));
}

/** The Service Type checkboxes as the form shows them: Maintenance is the parent of Preventive and Corrective. */
export interface ServiceTypeChoice {
  installation: boolean;
  maintenance: boolean;
  preventive: boolean;
  corrective: boolean;
}

export function choiceFromTypes(types: readonly string[] | null | undefined): ServiceTypeChoice {
  const t = normalizeServiceTypes(types);
  const preventive = t.includes("Preventive");
  const corrective = t.includes("Corrective");
  return { installation: t.includes("Installation"), maintenance: preventive || corrective, preventive, corrective };
}

/** What gets saved. Preventive / Corrective only count while Maintenance is ticked; "Maintenance" itself is never stored. */
export function typesFromChoice(c: ServiceTypeChoice): ServiceType[] {
  return normalizeServiceTypes([
    c.installation && "Installation",
    c.maintenance && c.preventive && "Preventive",
    c.maintenance && c.corrective && "Corrective",
  ].filter((t): t is string => Boolean(t)));
}

/** Why the current choice can't be saved, or null when it is fine. */
export function typeChoiceProblem(c: ServiceTypeChoice): string | null {
  if (!c.installation && !c.maintenance) return "Choose Installation, Maintenance, or both.";
  if (c.maintenance && !c.preventive && !c.corrective) return "Maintenance needs Preventive, Corrective, or both.";
  return null;
}

/** "Installation", "Maintenance (Preventive + Corrective)", "Installation + Maintenance (Corrective)"; "" when none. */
export function serviceTypeSummary(types: readonly string[] | null | undefined): string {
  const t = normalizeServiceTypes(types);
  const maintenance = MAINTENANCE_TYPES.filter((m) => t.includes(m));
  return [t.includes("Installation") && "Installation", maintenance.length > 0 && `Maintenance (${maintenance.join(" + ")})`]
    .filter(Boolean)
    .join(" + ");
}

/** A new Preventive visit never lands sooner than this, so it doesn't alert the engineer the moment it is created. */
const FIRST_VISIT_MIN_LEAD_DAYS = 2;

/**
 * First Preventive visit for a service: one quarter after it starts, then every quarter — the first of
 * those dates at least a couple of days ahead — at 09:00 WIB. A service that starts next year gets its
 * first visit three months after it goes live; one that is already running gets its next quarterly visit.
 */
export function firstPreventiveVisit(start: Date | string | number, now: Date | number = Date.now()): Date {
  const earliest = new Date(now).getTime() + FIRST_VISIT_MIN_LEAD_DAYS * 86_400_000;
  for (let n = 1; n <= 400; n++) {
    const visit = addMonthsUtc(new Date(start), n * PM_FREQUENCY_MONTHS.Quarterly);
    if (visit.getTime() >= earliest) {
      visit.setUTCHours(2, 0, 0, 0); // 09:00 WIB
      return visit;
    }
  }
  return new Date(earliest);
}
