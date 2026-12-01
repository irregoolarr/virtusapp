// What a service number's Service Type does once it is saved ("auto assign to the menu"):
//
//   Installation → a new Implementation project (Kickoff), led by the service's PIC
//   Preventive   → the first Preventive visit (quarterly), assigned to the PIC
//   Corrective   → nothing is created: a ticket is an incident with an SLA clock. The Corrective
//                  form simply offers services that include Corrective (checkServiceCoversCorrective).
//
// Customer, Partner, Product and PIC are copied from the service. Only types that were *newly*
// ticked are assigned, and a menu that already has a record for this service is left alone, so
// saving a service again never creates duplicates. This is the service workflow doing its job,
// so it runs whatever other permissions the person saving the service has.
import { eq } from "drizzle-orm";
import { db, implementations, preventiveMaintenances, serviceNumbers } from "@/db";
import { IMPLEMENTATION_DEFAULT_MILESTONES, PM_DEFAULT_CHECKLIST, type ServiceType } from "@/shared/constants";
import { implementationCreateSchema, preventiveCreateSchema } from "@/shared/schemas";
import { firstPreventiveVisit } from "@/shared/serviceRules";
import type { ServiceAssignment } from "@/shared/types";
import type { z } from "zod";
import { createImplementation } from "./implementations";
import { createPreventive } from "./preventive";

type ServiceRow = typeof serviceNumbers.$inferSelect;

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const reason = (err: unknown) => (err instanceof Error ? err.message : String(err));

function implementationInput(s: ServiceRow, now: Date): z.output<typeof implementationCreateSchema> {
  const stamp = Date.now();
  return {
    title: clip(`Installation — ${s.title}`, 180),
    description: `Installation for service number ${s.serviceNumber} (${s.title}). Added automatically from the service number.`,
    status: "Kickoff",
    projectType: "Other",
    progressPct: 0,
    // The service going live is the natural deadline; a service that already started has none until the lead sets one.
    targetGoLive: s.startDate.getTime() > now.getTime() ? s.startDate.toISOString() : null,
    blockers: null,
    milestones: IMPLEMENTATION_DEFAULT_MILESTONES.map((title, i) => ({ id: `ms-${stamp}-${i}`, title, completed: false })),
    customerId: s.customerId,
    partnerId: s.partnerId,
    serviceNumberId: s.id,
    productId: s.productId,
    leadUserId: s.picUserId,
  };
}

function preventiveInput(s: ServiceRow, now: Date): z.output<typeof preventiveCreateSchema> {
  const stamp = Date.now();
  return {
    title: clip(`Preventive maintenance — ${s.title}`, 180),
    description: `Preventive maintenance for service number ${s.serviceNumber} (${s.title}). Added automatically from the service number; the first visit is one quarter after the service starts.`,
    frequency: "Quarterly",
    status: "Scheduled",
    scheduledDate: firstPreventiveVisit(s.startDate, now).toISOString(),
    category: "Other",
    subcategory: "General",
    completionNotes: null,
    checklist: PM_DEFAULT_CHECKLIST.map((label, i) => ({ id: `chk-${stamp}-${i}`, label, done: false })),
    customerId: s.customerId,
    serviceNumberId: s.id,
    productId: s.productId,
    assigneeId: s.picUserId,
  };
}

/**
 * Add the saved service to the menus of the types in `added` (the newly ticked ones).
 * Never throws: a failure becomes a note so the service itself is still saved.
 */
export async function assignToMenus(
  service: ServiceRow,
  added: readonly ServiceType[],
  actorId: number
): Promise<{ assigned: ServiceAssignment[]; notes: string[] }> {
  const assigned: ServiceAssignment[] = [];
  const notes: string[] = [];
  const wantsImplementation = added.includes("Installation");
  const wantsPreventive = added.includes("Preventive");
  if (!wantsImplementation && !wantsPreventive) return { assigned, notes };

  const now = new Date();
  if (service.endDate.getTime() <= now.getTime()) {
    notes.push(`${service.serviceNumber} has already expired, so nothing was added to the Implementation or Preventive menu.`);
    return { assigned, notes };
  }

  if (wantsImplementation) {
    try {
      const [existing] = await db
        .select({ code: implementations.projectCode })
        .from(implementations)
        .where(eq(implementations.serviceNumberId, service.id))
        .limit(1);
      if (existing) {
        notes.push(`${service.serviceNumber} already has implementation ${existing.code}, so no new project was created.`);
      } else {
        const created = await createImplementation(implementationInput(service, now), actorId);
        assigned.push({ menu: "Implementation", code: created.projectCode });
      }
    } catch (err) {
      console.error("Service number → Implementation failed", err);
      notes.push(`The Implementation project could not be created: ${reason(err)}`);
    }
  }

  if (wantsPreventive) {
    try {
      const [existing] = await db
        .select({ code: preventiveMaintenances.planCode })
        .from(preventiveMaintenances)
        .where(eq(preventiveMaintenances.serviceNumberId, service.id))
        .limit(1);
      if (existing) {
        notes.push(`${service.serviceNumber} already has preventive plan ${existing.code}, so no new visit was scheduled.`);
      } else {
        const created = await createPreventive(preventiveInput(service, now), actorId);
        assigned.push({ menu: "Preventive", code: created.planCode });
      }
    } catch (err) {
      console.error("Service number → Preventive failed", err);
      notes.push(`The Preventive visit could not be scheduled: ${reason(err)}`);
    }
  }

  return { assigned, notes };
}
