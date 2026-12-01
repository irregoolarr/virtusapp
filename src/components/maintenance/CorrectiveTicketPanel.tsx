"use client";

import React, { useState } from "react";
import { CheckCheck, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { Pill, severityTone } from "@/components/grid/cells";
import { TextButton } from "@/components/Dialog";
import { ActivityHistory } from "@/components/records/ActivityHistory";
import { AttachmentsPanel, uploadAttachments } from "@/components/records/AttachmentsPanel";
import { FieldLabel, inputClass } from "@/components/FormFields";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { LockedNotice } from "@/components/maintenance/RecordTabs";
import { cn, formatDateTime, toLocalInput } from "@/lib/utils";
import { CM_CATEGORIES, CM_CATEGORY_NAMES, CM_SOURCES, CORRECTIVE_STAGES, SEVERITIES, SLA_HOURS_BY_SEVERITY, isCorrectiveDone } from "@/shared/constants";
import { defaultSlaDue, slaInfo } from "@/shared/sla";
import type { CorrectiveItem, CorrectiveRecordItem, MaintenanceSlot } from "@/shared/types";

/** Stages that can be chosen in the form; Resolved / Closed go through the actions. */
const WORK_STAGES = CORRECTIVE_STAGES.filter((s) => !isCorrectiveDone(s));
const SLA_TONE = { breached: "critical", missed: "critical", "at-risk": "high", "on-track": "normal", met: "done", none: "low" } as const;

function initialForm(record: CorrectiveRecordItem, item: CorrectiveItem | null) {
  if (item) {
    return {
      title: item.title,
      description: item.description,
      severity: item.severity,
      status: item.status,
      category: item.category,
      subcategory: item.subcategory,
      source: item.source,
      rootCause: item.rootCause ?? "",
      resolutionDetail: item.resolutionDetail ?? "",
      dueDate: toLocalInput(item.dueDate),
      partnerId: item.partnerId ? String(item.partnerId) : "",
      assigneeId: item.assigneeId ? String(item.assigneeId) : "",
    };
  }
  const engineer = record.assigneeId ?? record.service.picUserId;
  return {
    title: "",
    description: "",
    severity: "High",
    status: "Reported",
    category: "Other",
    subcategory: "General",
    source: "Portal",
    rootCause: "",
    resolutionDetail: "",
    dueDate: toLocalInput(defaultSlaDue("High")),
    partnerId: record.service.partnerId ? String(record.service.partnerId) : "",
    assigneeId: engineer ? String(engineer) : "",
  };
}

/** One "Corrective k" tab: log the ticket, or work it through Resolve → Close (or Reopen). */
export function CorrectiveTicketPanel({
  record,
  slot,
  isLast,
  onChanged,
}: {
  record: CorrectiveRecordItem;
  slot: MaintenanceSlot<CorrectiveItem>;
  /** The last logged ticket (only that one may be deleted, so tabs stay in order). */
  isLast: boolean;
  onChanged: () => Promise<void>;
}) {
  const { lookups, can } = useAuth();
  const { notify } = useToast();
  const canWrite = can("maintenance:write");
  const item = slot.item;
  const k = slot.sequence;
  const done = Boolean(item && isCorrectiveDone(item.status));
  const editable = canWrite && !slot.locked;

  const [form, setForm] = useState(() => initialForm(record, item));
  const [dueTouched, setDueTouched] = useState(Boolean(item));
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [action, setAction] = useState<null | "resolve" | "close" | "reopen">(null);
  const [actionText, setActionText] = useState("");
  const [notifyCustomer, setNotifyCustomer] = useState(Boolean(record.service.customerEmail));

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = {
        title: form.title,
        description: form.description,
        severity: form.severity,
        // Resolved / Closed go through the actions, not the form.
        ...(!done && { status: form.status }),
        category: form.category,
        subcategory: form.subcategory,
        source: form.source,
        rootCause: form.rootCause || null,
        ...(done && { resolutionDetail: form.resolutionDetail || null }),
        dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : null,
        partnerId: form.partnerId ? Number(form.partnerId) : null,
        assigneeId: form.assigneeId ? Number(form.assigneeId) : null,
      };
      const res = await fetch(item ? `/api/maintenance/corrective/${item.id}` : "/api/maintenance/corrective", {
        method: item ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item ? body : { ...body, recordId: record.id, sequence: k }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.error || "Failed to save the ticket", "error");
        return;
      }
      if (!item && pendingFiles.length > 0) {
        const failed = await uploadAttachments("corrective", data.item.id, pendingFiles);
        if (failed.length) notify(`Ticket logged, but these files failed: ${failed.join(", ")}`, "error");
      }
      notify(item ? `Corrective ${k} updated` : `Corrective ${k} logged as ${data.item.ticketCode}`);
      setPendingFiles([]);
      await onChanged();
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item || !action) return;
    const body =
      action === "resolve" ? { resolutionDetail: actionText, notifyCustomer } : action === "close" ? { note: actionText } : { reason: actionText };
    setSaving(true);
    try {
      const res = await fetch(`/api/maintenance/corrective/${item.id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.error || `Could not ${action} the ticket`, "error");
        return;
      }
      notify(`${item.ticketCode} ${action === "resolve" ? "resolved" : action === "close" ? "closed" : "reopened"}`);
      setAction(null);
      await onChanged();
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!item || !window.confirm(`Delete ${item.ticketCode} (Corrective ${k})? Its history and attachments go to the Recycle Bin.`)) return;
    const res = await fetch(`/api/maintenance/corrective/${item.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(data.error || "Could not delete the ticket", "error");
      return;
    }
    notify(`${item.ticketCode} deleted`);
    await onChanged();
  };

  const openAction = (next: "resolve" | "close" | "reopen") => {
    setActionText(next === "resolve" ? item?.resolutionDetail ?? "" : "");
    setAction(next);
  };

  const sla = item ? slaInfo(item, Date.now()) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-[#2B3036]">
            Corrective {k} of {record.quota}
            {item && <span className="ml-2 font-normal text-[#6B7280] tabular-nums">{item.ticketCode}</span>}
          </h2>
          {item ? (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[#6B7280]">
              <Pill tone={done ? "done" : "normal"}>{item.status}</Pill>
              <Pill tone={severityTone(item.severity)}>{item.severity}</Pill>
              {sla && <Pill tone={SLA_TONE[sla.state]} className="min-w-0">{sla.label}</Pill>}
              <span>Logged {formatDateTime(item.createdAt)}</span>
            </div>
          ) : (
            <p className="mt-1 text-[12.5px] text-[#6B7280]">Not logged yet. The SLA clock starts when you log it.</p>
          )}
        </div>
        {item && editable && (
          <div className="flex flex-wrap gap-1">
            {!done && (
              <TextButton tone="primary" onClick={() => openAction("resolve")}>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCheck className="w-4 h-4" /> Resolve
                </span>
              </TextButton>
            )}
            {item.status === "Resolved" && (
              <TextButton onClick={() => openAction("close")}>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" /> Close
                </span>
              </TextButton>
            )}
            {done && (
              <TextButton onClick={() => openAction("reopen")}>
                <span className="inline-flex items-center gap-1.5">
                  <RotateCcw className="w-4 h-4" /> Reopen
                </span>
              </TextButton>
            )}
            {isLast && can("maintenance:delete") && (
              <TextButton tone="danger" onClick={() => void remove()}>
                <span className="inline-flex items-center gap-1.5">
                  <Trash2 className="w-4 h-4" /> Delete
                </span>
              </TextButton>
            )}
          </div>
        )}
      </div>

      {slot.locked && <LockedNotice>Corrective {k} opens once Corrective {k - 1} is resolved or closed.</LockedNotice>}

      {action && item && (
        <form onSubmit={runAction} className="space-y-3 rounded-sm border border-[#BFD7EA] bg-[#F5F9FD] p-4">
          <h3 className="text-[13px] font-semibold text-[#2B3036]">
            {action === "resolve" ? `Resolve ${item.ticketCode}` : action === "close" ? `Close ${item.ticketCode}` : `Reopen ${item.ticketCode}`}
          </h3>
          <FieldLabel label={action === "resolve" ? "Resolution Detail" : action === "close" ? "Note (optional)" : "Reason"} required={action !== "close"}>
            <textarea
              rows={4}
              required={action !== "close"}
              minLength={action === "close" ? undefined : 5}
              maxLength={5000}
              value={actionText}
              onChange={(e) => setActionText(e.target.value)}
              placeholder={
                action === "resolve"
                  ? "What was the fix? e.g. Replaced faulty SFP on core switch port Gi1/0/24, link stable for 30 minutes."
                  : action === "close"
                    ? "e.g. Customer confirmed by phone."
                    : "e.g. Customer reports the link dropped again at 14:20."
              }
              className={inputClass}
            />
          </FieldLabel>
          {action === "resolve" && (
            <label className={cn("flex items-start gap-2 text-[13px]", record.service.customerEmail ? "text-[#2B3036]" : "text-[#8A94A0]")}>
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={!record.service.customerEmail}
                checked={notifyCustomer && Boolean(record.service.customerEmail)}
                onChange={(e) => setNotifyCustomer(e.target.checked)}
              />
              <span>
                Email the customer the resolution
                {record.service.customerEmail ? ` (${record.service.customerEmail})` : " (no customer contact email)"}
              </span>
            </label>
          )}
          <p className="text-[12px] text-[#6B7280]">
            {action === "resolve"
              ? `Resolving finishes Corrective ${k}${k < record.quota ? ` and opens Corrective ${k + 1}` : ""}.`
              : action === "reopen"
                ? `The ticket goes back to Diagnosing with a fresh SLA target${k < record.quota ? `, and Corrective ${k + 1} locks again until it is resolved` : ""}.`
                : "Close once the customer has confirmed the fix. It can still be reopened later."}
          </p>
          <div className="flex justify-end gap-1">
            <TextButton onClick={() => setAction(null)}>Cancel</TextButton>
            <TextButton type="submit" tone="primary" disabled={saving || (action !== "close" && actionText.trim().length < 5)}>
              {saving ? "Saving..." : action === "resolve" ? "Resolve" : action === "close" ? "Close ticket" : "Reopen"}
            </TextButton>
          </div>
        </form>
      )}

      <form onSubmit={save} className="space-y-4">
        <fieldset disabled={!editable} className={cn("space-y-4", !editable && "opacity-60")}>
          <FieldLabel label="Corrective Title" required>
            <input type="text" required value={form.title} onChange={(e) => set("title", e.target.value)} className={inputClass} />
          </FieldLabel>
          <FieldLabel label="Symptom & Description" required>
            <textarea rows={3} required value={form.description} onChange={(e) => set("description", e.target.value)} className={inputClass} />
          </FieldLabel>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FieldLabel label="Category" required>
              <select
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value, subcategory: CM_CATEGORIES[e.target.value]?.[0] ?? "General" }))}
                className={inputClass}
              >
                {CM_CATEGORY_NAMES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Subcategory" required>
              <select value={form.subcategory} onChange={(e) => set("subcategory", e.target.value)} className={inputClass}>
                {(CM_CATEGORIES[form.category] ?? ["General"]).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Source" required>
              <select value={form.source} onChange={(e) => set("source", e.target.value)} className={inputClass}>
                {CM_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FieldLabel label="Priority">
              <select
                value={form.severity}
                onChange={(e) => {
                  const severity = e.target.value;
                  // A new ticket follows the priority's default SLA until the date is edited by hand.
                  setForm((f) => ({ ...f, severity, dueDate: !item && !dueTouched ? toLocalInput(defaultSlaDue(severity)) : f.dueDate }));
                }}
                className={inputClass}
              >
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s} ({SLA_HOURS_BY_SEVERITY[s]}h SLA)
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Status">
              {done ? (
                <input value={form.status} disabled className={`${inputClass} bg-[#F6F7F8]`} />
              ) : (
                <select value={form.status} onChange={(e) => set("status", e.target.value)} className={inputClass}>
                  {WORK_STAGES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              )}
            </FieldLabel>
            <FieldLabel label="SLA Target">
              <input
                type="datetime-local"
                value={form.dueDate}
                onChange={(e) => {
                  setDueTouched(true);
                  set("dueDate", e.target.value);
                }}
                className={inputClass}
              />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldLabel label="Escalation Partner">
              <select value={form.partnerId} onChange={(e) => set("partnerId", e.target.value)} className={inputClass}>
                <option value="">— None —</option>
                {(lookups?.partners ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Assigned Engineer">
              <select value={form.assigneeId} onChange={(e) => set("assigneeId", e.target.value)} className={inputClass}>
                <option value="">— Unassigned —</option>
                {(lookups?.users ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </FieldLabel>
          </div>
          <FieldLabel label="Root Cause Analysis">
            <textarea rows={2} value={form.rootCause} onChange={(e) => set("rootCause", e.target.value)} className={inputClass} placeholder="Hardware fault, ISP degradation, config drift..." />
          </FieldLabel>
          {done && (
            <FieldLabel label="Resolution Detail" required>
              <textarea rows={3} required value={form.resolutionDetail} onChange={(e) => set("resolutionDetail", e.target.value)} className={inputClass} />
            </FieldLabel>
          )}
        </fieldset>

        {!slot.locked && (
          <AttachmentsPanel entityType="corrective" entityId={item?.id ?? null} canEdit={editable} pending={pendingFiles} onPendingChange={setPendingFiles} />
        )}
        {editable && (
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-sm bg-[#1668AC] hover:bg-[#0F4F86] text-white text-[13px] font-medium disabled:opacity-45">
              {saving ? "Saving..." : item ? `Save Corrective ${k}` : `Log Corrective ${k}`}
            </button>
          </div>
        )}
      </form>

      {item && <ActivityHistory entityType="corrective" entityId={item.id} canEdit={editable} />}
    </div>
  );
}
