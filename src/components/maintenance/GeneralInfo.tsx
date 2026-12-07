"use client";

import React from "react";
import Link from "next/link";
import { Download, FileText, Link2 } from "lucide-react";
import { Pill } from "@/components/grid/cells";
import { correctiveTabs, reportPagePath, reportPdfPath } from "@/components/maintenance/CorrectiveTicketPanel";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import { isCorrectiveDone } from "@/shared/constants";
import { serviceTypeSummary } from "@/shared/serviceRules";
import type { CorrectiveItem, MaintenanceRecordBase } from "@/shared/types";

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
 * General Info tab of a Corrective / Preventive record: where it comes from (its Service Number, which
 * opens for editing, and what it is linked to) and progress.
 */
export function GeneralInfo({
  record,
  used,
  done,
  tickets = [],
  canWrite,
  onOpenTab,
}: {
  record: MaintenanceRecordBase;
  used: number;
  done: number;
  /** Corrective only: the record's tickets (the finished ones are listed with their CM report). */
  tickets?: CorrectiveItem[];
  canWrite: boolean;
  /** Switch to the tab of a ticket (Completed Corrective Maintenance). */
  onOpenTab?: (sequence: number) => void;
}) {
  const s = record.service;
  const corrective = record.kind === "corrective";
  const noun = corrective ? "Corrective" : "Preventive";
  /** Tab names: CM 1, CM 2 … on a Corrective record; Preventive 1 … on a Preventive one. */
  const tabNoun = corrective ? "CM" : "Preventive";
  const unit = corrective ? "ticket" : "visit";
  const amountLabel = corrective ? "CM Amount" : "PM Amount";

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
            Customer, partner, product and the number of {tabNoun} tabs ({amountLabel}: {record.unlimited ? "Unlimited" : record.quota}) come
            from the Service Number: change them there. Each {tabNoun} tab opens once the one before it is {corrective ? "resolved or closed" : "completed"}.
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
          {corrective && <Row label="CM Option">{s.cmOption}</Row>}
          <Row label={corrective ? "CM Price" : "PM Price"}>{formatCurrency(corrective ? s.cmPriceIdr : s.pmPriceIdr)}</Row>
          <Row label={amountLabel}>
            {record.unlimited ? (
              "Unlimited"
            ) : (
              <>
                {record.quota} {unit}
                {record.quota === 1 ? "" : "s"}
              </>
            )}
          </Row>
          <Row label="Progress">
            {used} {record.unlimited ? "" : `of ${record.quota} `}
            {corrective ? "used" : "planned"} · {done} {corrective ? "resolved / closed" : "completed"}
          </Row>
        </dl>
      </div>

      {corrective && <CompletedCorrective recordId={record.id} tickets={tickets} canWrite={canWrite} onOpenTab={onOpenTab} />}

    </div>
  );
}

/** Finished Corrective tickets of the record, each with its CM report to download. */
function CompletedCorrective({
  recordId,
  tickets,
  canWrite,
  onOpenTab,
}: {
  recordId: number;
  tickets: CorrectiveItem[];
  canWrite: boolean;
  onOpenTab?: (sequence: number) => void;
}) {
  const finished = tickets.filter((t) => isCorrectiveDone(t.status)).sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
  const th = "px-3 py-2 text-left text-[12px] font-semibold text-[#4B5563] whitespace-nowrap";
  const td = "px-3 py-2 align-top text-[12.5px] text-[#2B3036]";
  return (
    <section className="space-y-2 border-t border-[#E9ECEF] pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[13.5px] font-semibold text-[#2B3036]">Completed Corrective Maintenance</h3>
        <span className="text-[12px] text-[#6B7280]">Resolved or closed tickets and their CM report (PDF)</span>
      </div>
      {finished.length === 0 ? (
        <p className="rounded-sm border border-dashed border-[#D9DEE3] px-4 py-3 text-[12.5px] text-[#6B7280]">
          No corrective ticket is finished yet. Press <strong>Resolved</strong> on a CM tab to fill in its CM report.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-sm border border-[#D9DEE3]">
          <table className="min-w-full border-collapse">
            <thead className="bg-[#F6F7F8] border-b border-[#D9DEE3]">
              <tr>
                <th className={th}>CM</th>
                <th className={th}>Ticket</th>
                <th className={th}>Corrective Title</th>
                <th className={`${th} text-right`}>Tickets Used</th>
                <th className={th}>Status</th>
                <th className={th}>Resolved</th>
                <th className={th}>Engineer</th>
                <th className={th}>CM Report</th>
              </tr>
            </thead>
            <tbody>
              {finished.map((t) => {
                const report = t.report;
                return (
                  <tr key={t.id} className="border-b border-[#E9ECEF] last:border-b-0">
                    <td className={`${td} whitespace-nowrap`}>
                      {onOpenTab && t.sequence ? (
                        <button type="button" onClick={() => onOpenTab(t.sequence!)} className="font-medium text-[#1668AC] hover:underline">
                          {correctiveTabs(t.sequence, t.ticketsUsed)}
                        </button>
                      ) : (
                        correctiveTabs(t.sequence, t.ticketsUsed)
                      )}
                    </td>
                    <td className={`${td} whitespace-nowrap tabular-nums`}>{t.ticketCode}</td>
                    <td className={`${td} min-w-[180px]`}>{t.title}</td>
                    <td className={`${td} text-right tabular-nums`}>{Math.max(1, t.ticketsUsed ?? 1)}</td>
                    <td className={td}>
                      <Pill tone="done">{t.status}</Pill>
                    </td>
                    <td className={`${td} whitespace-nowrap`}>{formatDateTime(t.resolvedAt)}</td>
                    <td className={`${td} whitespace-nowrap`}>{t.assigneeName ?? "—"}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      {report?.confirmedAt ? (
                        <a
                          href={reportPdfPath(t.id)}
                          download
                          title={`${report.pdfFileName ?? "CM report"}${report.pdfPages ? ` · ${report.pdfPages} pages` : ""}`}
                          className="inline-flex items-center gap-1.5 rounded-sm bg-[#1668AC] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#0F4F86]"
                        >
                          <Download className="w-3.5 h-3.5" /> Download
                        </a>
                      ) : canWrite ? (
                        <Link href={reportPagePath(recordId, t.id)} className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#1668AC] hover:underline">
                          <FileText className="w-3.5 h-3.5" /> Create report
                        </Link>
                      ) : (
                        <span className="text-[#8A94A0]">No report</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
