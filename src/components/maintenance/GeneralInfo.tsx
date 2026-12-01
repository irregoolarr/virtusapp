"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Link2 } from "lucide-react";
import { Pill } from "@/components/grid/cells";
import { FieldLabel, inputClass } from "@/components/FormFields";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { formatCurrency, formatDate } from "@/lib/utils";
import { serviceTypeSummary } from "@/shared/serviceRules";
import type { MaintenanceRecordBase } from "@/shared/types";

const STATUS_TONE = { Active: "normal", "Expiring Soon": "high", Expired: "critical" } as const;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[170px_1fr] gap-4 items-baseline py-1.5">
      <dt className="text-right text-[12.5px] font-semibold text-[#2B3036]">{label}:</dt>
      <dd className="text-[13px] text-[#4B5563] min-w-0 break-words">{children === null || children === undefined || children === "" ? "—" : children}</dd>
    </div>
  );
}

/**
 * General Info tab of a Corrective / Preventive record: where it comes from (its Service Number and
 * what it is linked to), progress, and the two things that belong to the record itself (default
 * engineer, notes).
 */
export function GeneralInfo({
  record,
  used,
  done,
  canWrite,
  onSaved,
}: {
  record: MaintenanceRecordBase;
  used: number;
  done: number;
  canWrite: boolean;
  onSaved: () => Promise<void> | void;
}) {
  const { lookups } = useAuth();
  const { notify } = useToast();
  const [assigneeId, setAssigneeId] = useState(record.assigneeId ? String(record.assigneeId) : "");
  const [notes, setNotes] = useState(record.notes ?? "");
  const [saving, setSaving] = useState(false);

  const s = record.service;
  const corrective = record.kind === "corrective";
  const noun = corrective ? "Corrective" : "Preventive";
  const unit = corrective ? "ticket" : "visit";
  const amountLabel = corrective ? "CM Amount" : "PM Amount";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/maintenance/${record.kind}/records/${record.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assigneeId: assigneeId ? Number(assigneeId) : null, notes: notes || null }),
      });
      if (!res.ok) {
        notify((await res.json().catch(() => ({}))).error || "Failed to save", "error");
        return;
      }
      notify(`${record.recordCode} updated`);
      await onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-sm border border-[#BFD7EA] bg-[#EEF5FB] px-4 py-3 text-[13px] text-[#1F3B57]">
        <Link2 className="w-4 h-4 mt-0.5 shrink-0 text-[#1668AC]" />
        <div className="space-y-1">
          <p>
            <strong>{record.recordCode}</strong> belongs to Service Number{" "}
            <Link href={`/services?open=${s.id}`} className="font-semibold text-[#1668AC] underline underline-offset-2">
              {s.serviceNumber}
            </Link>
            . It was created automatically when <em>Maintenance → {noun}</em> was ticked on that service.
          </p>
          <p>
            Customer, partner, product and the number of {noun} tabs ({amountLabel}: {record.quota}) come from the Service Number:
            change them there. Each {noun} tab opens once the one before it is {corrective ? "resolved or closed" : "completed"}.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-x-10">
        <dl>
          <Row label="Record">{record.recordCode}</Row>
          <Row label="Service Number">
            <Link href={`/services?open=${s.id}`} className="text-[#1668AC] hover:underline">
              {s.serviceNumber}
            </Link>
          </Row>
          <Row label="PID">{s.pid}</Row>
          <Row label="Service Name">{s.title}</Row>
          <Row label="Customer">{s.customerName}</Row>
          <Row label="Partner">{s.partnerName}</Row>
          <Row label="Product & Solution">{s.productName}</Row>
          <Row label="Service PIC">{s.picName}</Row>
        </dl>
        <dl>
          <Row label="Service Type">{serviceTypeSummary(s.serviceTypes)}</Row>
          <Row label="Contract">
            <span className="inline-flex flex-wrap items-center gap-2">
              {formatDate(s.startDate)} – {formatDate(s.endDate)}
              <Pill tone={STATUS_TONE[s.status]}>{s.status}</Pill>
            </span>
          </Row>
          <Row label="SLA Tier">{s.slaTier}</Row>
          <Row label={corrective ? "CM Price" : "PM Price"}>{formatCurrency(corrective ? s.cmPriceIdr : s.pmPriceIdr)}</Row>
          <Row label={amountLabel}>
            {record.quota} {unit}
            {record.quota === 1 ? "" : "s"}
          </Row>
          <Row label="Progress">
            {used} of {record.quota} {corrective ? "logged" : "planned"} · {done} {corrective ? "resolved / closed" : "completed"}
          </Row>
        </dl>
      </div>

      <form onSubmit={save} className="space-y-3 border-t border-[#E9ECEF] pt-4">
        <fieldset disabled={!canWrite} className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-3 disabled:opacity-70">
          <FieldLabel label={`Default Engineer (new ${unit}s)`}>
            <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={inputClass}>
              <option value="">— Unassigned —</option>
              {(lookups?.users ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </FieldLabel>
          <FieldLabel label={`General ${noun} Maintenance Notes`}>
            <textarea rows={3} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} placeholder="Access arrangements, escalation contacts, scope remarks…" />
          </FieldLabel>
        </fieldset>
        {canWrite && (
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-sm bg-[#1668AC] hover:bg-[#0F4F86] text-white text-[13px] font-medium disabled:opacity-45">
              {saving ? "Saving..." : "Save General Info"}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
