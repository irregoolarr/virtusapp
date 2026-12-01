// Pure rules for service numbers (no server or database needed): status from the End Date,
// the Service Type checkboxes, and the first Preventive visit.
import assert from "node:assert/strict";
import test from "node:test";
import {
  addMonthsUtc,
  choiceFromTypes,
  firstPreventiveVisit,
  normalizeServiceTypes,
  serviceStatus,
  serviceTypeSummary,
  typeChoiceProblem,
  typesFromChoice,
} from "../src/shared/serviceRules";

const utc = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

test("addMonthsUtc keeps the day, or clamps to the last day of a shorter month", () => {
  assert.equal(addMonthsUtc(utc("2026-12-01"), 3).toISOString(), "2027-03-01T00:00:00.000Z");
  assert.equal(addMonthsUtc(utc("2026-08-31"), 3).toISOString(), "2026-11-30T00:00:00.000Z");
  assert.equal(addMonthsUtc(utc("2027-11-30"), 3).toISOString(), "2028-02-29T00:00:00.000Z"); // leap year
  assert.equal(addMonthsUtc(utc("2026-11-15"), 3).toISOString(), "2027-02-15T00:00:00.000Z"); // across the new year
});

test("Status follows the End Date: Active → Expiring Soon at 3 months left → Expired when reached", () => {
  const now = utc("2026-12-01");
  // far from the end: Active (what every normal new service starts as)
  assert.equal(serviceStatus(utc("2027-12-01"), now), "Active");
  assert.equal(serviceStatus(utc("2027-03-02"), now), "Active"); // 3 months and a day left
  // 3 months or less left
  assert.equal(serviceStatus(utc("2027-03-01"), now), "Expiring Soon"); // exactly 3 months left
  assert.equal(serviceStatus(utc("2026-12-31"), now), "Expiring Soon");
  assert.equal(serviceStatus(new Date(now.getTime() + 1), now), "Expiring Soon"); // one millisecond left
  // the End Date is reached
  assert.equal(serviceStatus(now, now), "Expired");
  assert.equal(serviceStatus(utc("2026-11-30"), now), "Expired");
  // strings and timestamps work too (the API sends ISO strings)
  assert.equal(serviceStatus("2027-12-01T00:00:00.000Z", now.getTime()), "Active");
});

test("A service flips status as time passes", () => {
  const end = utc("2027-06-30");
  assert.equal(serviceStatus(end, utc("2027-03-29")), "Active");
  assert.equal(serviceStatus(end, utc("2027-03-30")), "Expiring Soon"); // 3 months before 30 Jun
  assert.equal(serviceStatus(end, utc("2027-06-29")), "Expiring Soon");
  assert.equal(serviceStatus(end, utc("2027-06-30")), "Expired");
});

test("Service Type: Installation, or Maintenance → Preventive / Corrective, stored as three types", () => {
  assert.deepEqual(normalizeServiceTypes(["Corrective", "Installation", "Installation", "Bogus"]), ["Installation", "Corrective"]);
  assert.deepEqual(normalizeServiceTypes(null), []);

  const none = { installation: false, maintenance: false, preventive: false, corrective: false };
  assert.equal(typeChoiceProblem(none), "Choose Installation, Maintenance, or both.");
  assert.equal(typeChoiceProblem({ ...none, maintenance: true }), "Maintenance needs Preventive, Corrective, or both.");
  assert.equal(typeChoiceProblem({ ...none, installation: true }), null);
  assert.equal(typeChoiceProblem({ ...none, maintenance: true, corrective: true }), null);

  assert.deepEqual(typesFromChoice({ ...none, installation: true }), ["Installation"]);
  assert.deepEqual(typesFromChoice({ installation: true, maintenance: true, preventive: true, corrective: true }), ["Installation", "Preventive", "Corrective"]);
  assert.deepEqual(typesFromChoice({ ...none, maintenance: true, corrective: true }), ["Corrective"]);
  // children only count while Maintenance is ticked
  assert.deepEqual(typesFromChoice({ ...none, preventive: true, corrective: true }), []);

  // what is saved comes back as the same checkboxes
  for (const types of [["Installation"], ["Preventive"], ["Corrective"], ["Preventive", "Corrective"], ["Installation", "Preventive", "Corrective"]] as const) {
    assert.deepEqual(typesFromChoice(choiceFromTypes(types)), [...types]);
  }
  assert.deepEqual(choiceFromTypes([]), none);
  assert.deepEqual(choiceFromTypes(null), none);
});

test("Service Type reads back as Installation / Maintenance (kinds)", () => {
  assert.equal(serviceTypeSummary(["Installation"]), "Installation");
  assert.equal(serviceTypeSummary(["Corrective"]), "Maintenance (Corrective)");
  assert.equal(serviceTypeSummary(["Corrective", "Preventive"]), "Maintenance (Preventive + Corrective)");
  assert.equal(serviceTypeSummary(["Installation", "Preventive"]), "Installation + Maintenance (Preventive)");
  assert.equal(serviceTypeSummary([]), "");
  assert.equal(serviceTypeSummary(null), "");
});

test("First Preventive visit: a quarter after the service starts, never sooner than 2 days ahead, 09:00 WIB", () => {
  const now = utc("2026-12-01");
  // service starts in the future: first visit is 3 months after it starts
  assert.equal(firstPreventiveVisit(utc("2027-02-01"), now).toISOString(), "2027-05-01T02:00:00.000Z");
  // service already running: the next quarterly date after today (15 Jan 2026 + 4 quarters)
  assert.equal(firstPreventiveVisit(utc("2026-01-15"), now).toISOString(), "2027-01-15T02:00:00.000Z");
  // a quarterly date that is only 1 day away is skipped for the next one
  assert.equal(firstPreventiveVisit(utc("2026-09-02"), now).toISOString(), "2027-03-02T02:00:00.000Z");
  // exactly 2 days away is fine
  assert.equal(firstPreventiveVisit(utc("2026-09-03"), now).toISOString(), "2026-12-03T02:00:00.000Z");
  // month-end start dates clamp instead of overflowing into the next month
  assert.equal(firstPreventiveVisit(utc("2026-11-30"), now).toISOString(), "2027-02-28T02:00:00.000Z");
});
