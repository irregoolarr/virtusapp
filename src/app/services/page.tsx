"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, BellPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { DataGrid, GridPage, GridSelect, type GridColumn } from "@/components/grid/DataGrid";
import { DetailList } from "@/components/grid/DetailPane";
import { Mono, Pill } from "@/components/grid/cells";
import { RecordModal } from "@/components/RecordModal";
import { MoneyInput } from "@/components/MoneyInput";
import { FieldLabel, FormActions, inputClass } from "@/components/FormFields";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { useConfirm } from "@/components/ConfirmProvider";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { CM_OPTIONS, MAINTENANCE_MAX_SLOTS, RECOG_STATUSES, SERVICE_STATUSES, SLA_TIERS, isUnlimitedCm, type ServiceType } from "@/shared/constants";
import { choiceFromTypes, servicePrice, serviceStatus, serviceTypeSummary, typeChoiceProblem, typesFromChoice } from "@/shared/serviceRules";
import type { ServiceItem, ServiceSaveResponse } from "@/shared/types";
import { useOpenFromLink } from "@/components/useOpenFromLink";

type ServiceRow = ServiceItem;

const DAY = 86_400_000;
const toDateInput = (v: string | Date) => new Date(v).toISOString().slice(0, 10);

const emptyForm = {
  serviceNumber: "",
  pid: "",
  title: "",
  // Service Type: Installation, and/or Maintenance with Preventive and/or Corrective under it.
  installation: false,
  maintenance: false,
  preventive: false,
  corrective: false,
  slaTier: "24x7 Platinum",
  // CM Option: Standard / Managed Service use the CM amount; Unlimited has no CM limit.
  cmOption: "Standard",
  // Price Service breakdown (each part shows only while its type is ticked); the total is calculated.
  installPriceIdr: 0,
  pmPriceIdr: 0,
  pmCount: 4,
  cmPriceIdr: 0,
  cmCount: 4,
  startDate: "",
  endDate: "",
  customerId: "",
  partnerId: "",
  productId: "",
  solutionId: "",
  solutionCategoryId: "",
  // Revenue recognition, set by hand: Recog needs the date it was recognized.
  recogStatus: "Not Recog",
  recogDate: "",
  picUserId: "",
  notes: "",
};
type Form = typeof emptyForm;

const STATUS_TONE = { Active: "normal", "Expiring Soon": "high", Expired: "critical" } as const;

/** Installation is blue; the two maintenance kinds are grey (they sit under "Maintenance"). */
function TypeChips({ types }: { types: ServiceType[] }) {
  if (types.length === 0) return <span className="text-[#8A94A0]">—</span>;
  return (
    <span className="inline-flex items-center gap-1">
      {types.map((t) => (
        <span
          key={t}
          className={cn(
            "inline-flex h-5 items-center rounded-sm px-1.5 text-[11.5px] font-medium",
            t === "Installation" ? "bg-[#DCEBFA] text-[#14507F]" : "bg-[#E4E8ED] text-[#3F4A56]"
          )}
        >
          {t}
        </span>
      ))}
    </span>
  );
}

const checkboxClass = "h-4 w-4 shrink-0 accent-[#1668AC]";

export default function ServicesPage() {
  const { user, lookups, can, refreshLookups } = useAuth();
  const { notify } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [items, setItems] = useState<ServiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [recogFilter, setRecogFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [onlyMine, setOnlyMine] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Form>(emptyForm);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/services", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) void loadItems();
  }, [user, loadItems]);

  // Status follows the End Date, so keep it current while the page stays open.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const statusOf = useCallback((r: ServiceRow) => serviceStatus(r.endDate, now), [now]);
  const daysLeft = useCallback((end: string) => Math.ceil((new Date(end).getTime() - now) / DAY), [now]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return items.filter((s) => {
      if (onlyMine && user && s.picUserId !== user.id) return false;
      if (statusFilter !== "ALL" && statusOf(s) !== statusFilter) return false;
      if (typeFilter !== "ALL" && !s.serviceTypes.includes(typeFilter as ServiceType)) return false;
      if (recogFilter !== "ALL" && s.recogStatus !== recogFilter) return false;
      if (!q) return true;
      return [s.serviceNumber, s.pid, s.title, s.customerName, s.partnerName, s.productName, s.solutionName, s.solutionCategoryName, s.picName, s.slaTier, s.recogStatus, serviceTypeSummary(s.serviceTypes)]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [items, onlyMine, user, statusFilter, typeFilter, recogFilter, search, statusOf]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...emptyForm,
      serviceNumber: `SRV-${new Date().getFullYear()}-${1000 + items.length + 1}`,
      startDate: toDateInput(new Date()),
      endDate: toDateInput(new Date(Date.now() + 365 * DAY)),
      customerId: lookups?.customers[0]?.id ? String(lookups.customers[0].id) : "",
      productId: lookups?.products[0]?.id ? String(lookups.products[0].id) : "",
      picUserId: user ? String(user.id) : "",
    });
    setModalOpen(true);
  };

  const openEdit = (row: ServiceRow) => {
    setEditing(row);
    setForm({
      serviceNumber: row.serviceNumber,
      pid: row.pid ?? "",
      title: row.title,
      ...choiceFromTypes(row.serviceTypes),
      slaTier: row.slaTier,
      cmOption: row.cmOption,
      installPriceIdr: row.installPriceIdr,
      pmPriceIdr: row.pmPriceIdr,
      pmCount: row.pmCount || 4,
      cmPriceIdr: row.cmPriceIdr,
      cmCount: row.cmCount || 4,
      startDate: toDateInput(row.startDate),
      endDate: toDateInput(row.endDate),
      customerId: String(row.customerId),
      partnerId: row.partnerId ? String(row.partnerId) : "",
      productId: row.productId ? String(row.productId) : "",
      solutionId: row.solutionId ? String(row.solutionId) : "",
      solutionCategoryId: row.solutionCategoryId ? String(row.solutionCategoryId) : "",
      recogStatus: row.recogStatus,
      recogDate: row.recogDate ? toDateInput(row.recogDate) : "",
      picUserId: row.picUserId ? String(row.picUserId) : "",
      notes: row.notes ?? "",
    });
    setModalOpen(true);
  };

  // Deep link from the notification bell: <page>?open=<id> opens that record.
  useOpenFromLink(items, openEdit);

  const problem = typeChoiceProblem(form);
  /** What the status will be once saved: it only depends on the End Date. */
  const formStatus = form.endDate ? serviceStatus(form.endDate, now) : "Active";
  /** Live total of the breakdown, exactly as the server will store it. */
  const formPrice = servicePrice({ serviceTypes: typesFromChoice(form), ...form });
  const showPm = form.maintenance && form.preventive;
  const showCm = form.maintenance && form.corrective;
  const cmUnlimited = isUnlimitedCm(form.cmOption);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) {
      notify(problem, "error");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        serviceNumber: form.serviceNumber,
        pid: form.pid.trim() || null,
        title: form.title,
        serviceTypes: typesFromChoice(form),
        slaTier: form.slaTier,
        cmOption: form.cmOption,
        installPriceIdr: Number(form.installPriceIdr) || 0,
        pmPriceIdr: Number(form.pmPriceIdr) || 0,
        pmCount: Number(form.pmCount) || 0,
        cmPriceIdr: Number(form.cmPriceIdr) || 0,
        cmCount: cmUnlimited ? 0 : Number(form.cmCount) || 0,
        startDate: form.startDate,
        endDate: form.endDate,
        customerId: Number(form.customerId),
        partnerId: form.partnerId ? Number(form.partnerId) : null,
        productId: form.productId ? Number(form.productId) : null,
        solutionId: form.solutionId ? Number(form.solutionId) : null,
        solutionCategoryId: form.solutionId && form.solutionCategoryId ? Number(form.solutionCategoryId) : null,
        recogStatus: form.recogStatus,
        recogDate: form.recogStatus === "Recog" ? form.recogDate : null,
        picUserId: form.picUserId ? Number(form.picUserId) : null,
        notes: form.notes || null,
      };
      const res = await fetch(editing ? `/api/services/${editing.id}` : "/api/services", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data: Partial<ServiceSaveResponse> & { error?: string } = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.error || "Failed to save service number", "error");
        return;
      }
      const assigned = data.assigned ?? [];
      notify(
        `${editing ? "Service number updated." : "Service number registered."}${
          assigned.length ? ` Added to ${assigned.map((a) => `${a.menu} (${a.code})`).join(" and ")}.` : ""
        }`
      );
      if (data.notes?.length) notify(data.notes.join(" "), "error");
      setModalOpen(false);
      await Promise.all([loadItems(), refreshLookups()]);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    const res = await fetch(`/api/services/${editing.id}`, { method: "DELETE" });
    if (res.ok) {
      notify("Service number removed");
      setModalOpen(false);
      await Promise.all([loadItems(), refreshLookups()]);
    }
  };

  const deleteRow = async (row: ServiceRow | null) => {
    if (!row || !(await confirm({ title: "Delete service number", message: `Delete ${row.serviceNumber}? It goes to the Recycle Bin with its Preventive / Corrective records.`, tone: "danger", confirmLabel: "Delete" }))) return;
    const res = await fetch(`/api/services/${row.id}`, { method: "DELETE" });
    if (res.ok) {
      notify("Service number removed");
      await Promise.all([loadItems(), refreshLookups()]);
    } else {
      notify("Missing permission to delete", "error");
    }
  };

  const columns: GridColumn<ServiceRow>[] = [
    { key: "serviceNumber", header: "Service Number", width: 140, render: (r) => <Mono>{r.serviceNumber}</Mono> },
    { key: "pid", header: "PID", width: 110 },
    { key: "customerName", header: "Customer", width: 170 },
    { key: "partnerName", header: "Partner", width: 150 },
    { key: "title", header: "Service Name", width: 240, wrap: true },
    {
      key: "serviceTypes",
      header: "Service Type",
      width: 240,
      value: (r) => serviceTypeSummary(r.serviceTypes),
      render: (r) => <TypeChips types={r.serviceTypes} />,
    },
    {
      key: "status",
      header: "Status",
      width: 130,
      value: (r) => statusOf(r),
      render: (r) => <Pill tone={STATUS_TONE[statusOf(r)]}>{statusOf(r)}</Pill>,
    },
    { key: "priceIdr", header: "Price Service", width: 140, align: "right", render: (r) => formatCurrency(r.priceIdr) },
    { key: "startDate", header: "Start Date", width: 120, value: (r) => toDateInput(r.startDate), render: (r) => formatDate(r.startDate) },
    {
      key: "endDate",
      header: "End Date",
      width: 130,
      value: (r) => toDateInput(r.endDate),
      render: (r) => {
        const d = daysLeft(r.endDate);
        const soon = d >= 0 && d <= 30;
        return (
          <span className={cn("inline-flex items-center gap-1.5", soon && "text-[#B45309] font-medium")}>
            {formatDate(r.endDate)}
            {soon && <AlertTriangle className="w-3.5 h-3.5" />}
          </span>
        );
      },
    },
    { key: "productName", header: "Product", width: 170 },
    {
      key: "solutionName",
      header: "Solution",
      width: 190,
      value: (r) => [r.solutionName, r.solutionCategoryName].filter(Boolean).join(" · "),
    },
    {
      key: "recogStatus",
      header: "Recog",
      width: 110,
      render: (r) => <Pill tone={r.recogStatus === "Recog" ? "done" : "low"}>{r.recogStatus}</Pill>,
    },
    {
      key: "recogDate",
      header: "Recog Date",
      width: 120,
      value: (r) => (r.recogDate ? toDateInput(r.recogDate) : ""),
      render: (r) => (r.recogDate ? formatDate(r.recogDate) : "—"),
    },
    { key: "slaTier", header: "SLA Tier", width: 120 },
    { key: "cmOption", header: "CM Option", width: 130 },
    { key: "picName", header: "Assigned PIC", width: 150 },
  ];

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const solutionCategories = (lookups?.solutions ?? []).find((s) => String(s.id) === form.solutionId)?.categories ?? [];

  return (
    <AppShell>
      <GridPage>
        <DataGrid
          title="Service Numbers"
          columns={columns}
          rows={filtered}
          getRowId={(r) => r.id}
          exportName="service-numbers"
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search number, PID, customer, partner, name..."
          loading={loading}
          onRefresh={() => void loadItems()}
          onOpen={(r) => openEdit(r)}
          actions={[
            { label: "New", onClick: openCreate, hidden: !can("services:write") },
            { label: "Open", needsSelection: true, onClick: (r) => r && openEdit(r) },
            { label: "Delete", needsSelection: true, tone: "danger", hidden: !can("services:delete"), onClick: (r) => void deleteRow(r) },
            { label: "My Items", active: onlyMine, onClick: () => setOnlyMine((m) => !m) },
          ]}
          filters={
            <>
              <GridSelect
                label="Service type"
                value={typeFilter}
                onChange={setTypeFilter}
                options={[
                  { value: "ALL", label: "All types" },
                  { value: "Installation", label: "Installation" },
                  { value: "Preventive", label: "Maintenance · Preventive" },
                  { value: "Corrective", label: "Maintenance · Corrective" },
                ]}
              />
              <GridSelect
                label="Status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={["ALL", ...SERVICE_STATUSES].map((s) => ({ value: s, label: s === "ALL" ? "All statuses" : s }))}
              />
              <GridSelect
                label="Recog"
                value={recogFilter}
                onChange={setRecogFilter}
                options={["ALL", ...RECOG_STATUSES].map((s) => ({ value: s, label: s === "ALL" ? "Recog & Not Recog" : s }))}
              />
            </>
          }
          detail={(r) => {
            const d = daysLeft(r.endDate);
            return (
              <DetailList
                items={[
                  ["Customer", r.customerName],
                  ["Partner", r.partnerName],
                  ["PID", r.pid],
                  ["Service Type", serviceTypeSummary(r.serviceTypes)],
                  ["Product", r.productName],
                  ["Solution", [r.solutionName, r.solutionCategoryName].filter(Boolean).join(" · ")],
                  ["Recog", r.recogStatus === "Recog" && r.recogDate ? `Recog · ${formatDate(r.recogDate)}` : "Not Recog"],
                  ["SLA Tier", r.slaTier],
                  ...(r.serviceTypes.includes("Corrective") ? ([["CM Option", r.cmOption]] as Array<[string, string]>) : []),
                  [
                    "Price Breakdown",
                    [
                      r.serviceTypes.includes("Installation") && `Installation ${formatCurrency(r.installPriceIdr)}`,
                      r.serviceTypes.includes("Preventive") && `PM ${formatCurrency(r.pmPriceIdr)} (${r.pmCount} visits)`,
                      r.serviceTypes.includes("Corrective") &&
                        `CM ${formatCurrency(r.cmPriceIdr)} (${isUnlimitedCm(r.cmOption) ? "unlimited tickets" : `${r.cmCount} tickets`})`,
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  ],
                  ["Contract", `${formatDate(r.startDate)} – ${formatDate(r.endDate)}`],
                  ["Days Remaining", d > 0 ? String(d) : "Expired"],
                  ["Notes", r.notes],
                ]}
              />
            );
          }}
        />
      </GridPage>

      <RecordModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? editing.title : "Register Service Number"}
        subtitle={editing?.serviceNumber}
        canDelete={Boolean(editing && can("services:delete"))}
        onDelete={handleDelete}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldLabel label="Service Number" required>
              <input
                type="text"
                required
                value={form.serviceNumber}
                onChange={(e) => set("serviceNumber", e.target.value)}
                className={inputClass}
              />
            </FieldLabel>
            <FieldLabel label="PID">
              <input
                type="text"
                maxLength={64}
                value={form.pid}
                onChange={(e) => set("pid", e.target.value)}
                placeholder="Project ID"
                className={inputClass}
              />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldLabel label="Customer" required>
              <select required value={form.customerId} onChange={(e) => set("customerId", e.target.value)} className={inputClass}>
                <option value="">— Select —</option>
                {(lookups?.customers ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Partner">
              <select value={form.partnerId} onChange={(e) => set("partnerId", e.target.value)} className={inputClass}>
                <option value="">— None —</option>
                {(lookups?.partners ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </FieldLabel>
          </div>

          <FieldLabel label="Service Name" required>
            <input type="text" required value={form.title} onChange={(e) => set("title", e.target.value)} className={inputClass} />
          </FieldLabel>

          <fieldset className="space-y-1.5">
            <legend className="text-[12px] font-medium text-[#4B5563]">
              Service Type<span className="text-rose-500 ml-0.5">*</span>
            </legend>
            <div className="rounded-sm border border-[#C9D0D7] px-3.5 py-3 space-y-2.5">
              <label className="flex items-center gap-2.5 text-[13px] text-[#2B3036]">
                <input
                  type="checkbox"
                  className={checkboxClass}
                  checked={form.installation}
                  onChange={(e) => set("installation", e.target.checked)}
                />
                <span className="font-medium">Installation</span>
                <span className="text-[12px] text-[#6B7280]">added to the Implementation menu</span>
              </label>
              <label className="flex items-center gap-2.5 text-[13px] text-[#2B3036]">
                <input
                  type="checkbox"
                  className={checkboxClass}
                  checked={form.maintenance}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    // Unticking Maintenance clears its two kinds so nothing hidden is saved.
                    setForm((f) => ({ ...f, maintenance: checked, ...(checked ? {} : { preventive: false, corrective: false }) }));
                  }}
                />
                <span className="font-medium">Maintenance</span>
                <span className="text-[12px] text-[#6B7280]">choose Preventive, Corrective, or both</span>
              </label>
              {form.maintenance && (
                <div className="ml-[7px] space-y-2.5 border-l-2 border-[#E4E8ED] pl-5">
                  <label className="flex items-center gap-2.5 text-[13px] text-[#2B3036]">
                    <input
                      type="checkbox"
                      className={checkboxClass}
                      checked={form.preventive}
                      onChange={(e) => set("preventive", e.target.checked)}
                    />
                    <span className="font-medium">Preventive</span>
                    <span className="text-[12px] text-[#6B7280]">added to the Preventive menu</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-[13px] text-[#2B3036]">
                    <input
                      type="checkbox"
                      className={checkboxClass}
                      checked={form.corrective}
                      onChange={(e) => set("corrective", e.target.checked)}
                    />
                    <span className="font-medium">Corrective</span>
                    <span className="text-[12px] text-[#6B7280]">available in the Corrective menu</span>
                  </label>
                </div>
              )}
            </div>
            {problem ? (
              // Plain guidance until a choice is started; amber when Maintenance is ticked with nothing under it.
              <p className={cn("text-[12px]", form.installation || form.maintenance ? "text-[#B45309]" : "text-[#6B7280]")}>{problem}</p>
            ) : (
              editing && (
                <p className="text-[12px] text-[#6B7280]">
                  Types you tick now are added to their menu when you save. Unticking a type does not delete records already created.
                </p>
              )
            )}
          </fieldset>

          <fieldset className="space-y-1.5">
            <legend className="text-[12px] font-medium text-[#4B5563]">Price Service</legend>
            <div className="rounded-sm border border-[#C9D0D7] px-3.5 py-3 space-y-3">
              {!form.installation && !showPm && !showCm && (
                <p className="text-[12.5px] text-[#6B7280]">Tick a Service Type above to enter its price.</p>
              )}
              {form.installation && (
                <FieldLabel label="Installation Total Price (IDR)">
                  <MoneyInput value={form.installPriceIdr} onChange={(v) => set("installPriceIdr", v)} />
                </FieldLabel>
              )}
              {showPm && (
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_170px] gap-3">
                  <FieldLabel label="PM Price (IDR)">
                    <MoneyInput value={form.pmPriceIdr} onChange={(v) => set("pmPriceIdr", v)} />
                  </FieldLabel>
                  <FieldLabel label="Amount of PM (visits)" required>
                    <input
                      type="number"
                      required
                      min={1}
                      max={MAINTENANCE_MAX_SLOTS}
                      value={form.pmCount}
                      onChange={(e) => set("pmCount", Number(e.target.value))}
                      className={inputClass}
                    />
                  </FieldLabel>
                </div>
              )}
              {showCm && (
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_170px] gap-3">
                  <FieldLabel label="CM Price (IDR)">
                    <MoneyInput value={form.cmPriceIdr} onChange={(v) => set("cmPriceIdr", v)} />
                  </FieldLabel>
                  {cmUnlimited ? (
                    <div className="space-y-1.5">
                      <span className="text-[12px] font-medium text-[#4B5563]">Amount of CM (tickets)</span>
                      <div className="flex min-h-[36px] items-center text-[13px] text-[#2B3036]">Unlimited (CM Option)</div>
                    </div>
                  ) : (
                    <FieldLabel label="Amount of CM (tickets)" required>
                      <input
                        type="number"
                        required
                        min={1}
                        max={MAINTENANCE_MAX_SLOTS}
                        value={form.cmCount}
                        onChange={(e) => set("cmCount", Number(e.target.value))}
                        className={inputClass}
                      />
                    </FieldLabel>
                  )}
                </div>
              )}
              {(showPm || showCm) && (
                <p className="text-[12px] text-[#6B7280]">
                  The amounts set the tabs on this service&apos;s records:
                  {showPm && ` Preventive 1–${form.pmCount || 0} (visits spread over the contract)`}
                  {showPm && showCm && ";"}
                  {showCm && (cmUnlimited ? " CM tabs as needed (unlimited)" : ` CM 1–${form.cmCount || 0}`)}.
                </p>
              )}
              <dl className="border-t border-[#E9ECEF] pt-2.5 space-y-1 text-[13px]">
                {form.maintenance && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#4B5563]">Maintenance (PM + CM)</dt>
                    <dd className="tabular-nums">{formatCurrency(formPrice.maintenance)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4 font-semibold text-[#2B3036]">
                  <dt>Total Price Service</dt>
                  <dd className="tabular-nums">{formatCurrency(formPrice.total)}</dd>
                </div>
              </dl>
            </div>
          </fieldset>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="text-[12px] font-medium text-[#4B5563]">Status</span>
              <div className="flex min-h-[36px] items-center">
                <Pill tone={STATUS_TONE[formStatus]}>{formStatus}</Pill>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FieldLabel label="SLA Tier">
                <select value={form.slaTier} onChange={(e) => set("slaTier", e.target.value)} className={inputClass}>
                  {SLA_TIERS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </FieldLabel>
              <FieldLabel label="CM Option">
                <select value={form.cmOption} onChange={(e) => set("cmOption", e.target.value)} className={inputClass}>
                  {CM_OPTIONS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </FieldLabel>
            </div>
          </div>
          <p className="-mt-2 text-[12px] text-[#6B7280]">
            Status is automatic: Active when created, Expiring Soon once 3 months or less are left to the End Date, Expired when the End Date is reached.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldLabel label="Start Date" required>
              <input type="date" required value={form.startDate} onChange={(e) => set("startDate", e.target.value)} className={inputClass} />
            </FieldLabel>
            <FieldLabel label="End Date" required>
              <input
                type="date"
                required
                min={form.startDate || undefined}
                value={form.endDate}
                onChange={(e) => set("endDate", e.target.value)}
                className={inputClass}
              />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldLabel label="Solution">
              <select
                value={form.solutionId}
                onChange={(e) => setForm((f) => ({ ...f, solutionId: e.target.value, solutionCategoryId: "" }))}
                className={inputClass}
              >
                <option value="">— Select —</option>
                {(lookups?.solutions ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.status !== "Active" ? ` (${s.status})` : ""}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Category">
              <select
                value={form.solutionCategoryId}
                disabled={!form.solutionId || solutionCategories.length === 0}
                onChange={(e) => set("solutionCategoryId", e.target.value)}
                className={inputClass}
              >
                <option value="">{form.solutionId && solutionCategories.length === 0 ? "— No categories —" : "— Select —"}</option>
                {solutionCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldLabel label="Recog">
              <select
                value={form.recogStatus}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    recogStatus: e.target.value,
                    recogDate: e.target.value === "Recog" ? f.recogDate || toDateInput(new Date()) : "",
                  }))
                }
                className={inputClass}
              >
                {RECOG_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Recog Date" required={form.recogStatus === "Recog"}>
              <input
                type="date"
                required={form.recogStatus === "Recog"}
                disabled={form.recogStatus !== "Recog"}
                value={form.recogDate}
                onChange={(e) => set("recogDate", e.target.value)}
                className={inputClass}
              />
            </FieldLabel>
          </div>
          <p className="-mt-2 text-[12px] text-[#6B7280]">
            Recog: the revenue is recognized. Its prices count on the Dashboard and toward the product&apos;s target for the period holding the Recog
            Date (Installation → Products, Maintenance → Services).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldLabel label="Product">
              <select value={form.productId} onChange={(e) => set("productId", e.target.value)} className={inputClass}>
                <option value="">— Select —</option>
                {(lookups?.products ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.status !== "Active" ? ` (${p.status})` : ""}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Assigned PIC">
              <select value={form.picUserId} onChange={(e) => set("picUserId", e.target.value)} className={inputClass}>
                <option value="">— Unassigned —</option>
                {(lookups?.users ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </FieldLabel>
          </div>

          {editing && (
            <button
              type="button"
              onClick={() => router.push(`/events?ref=${editing.serviceNumber}`)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-sm border border-[#C9D0D7] py-2 text-[12.5px] font-medium text-[#2B3036] hover:bg-[#F6F7F8]"
            >
              <BellPlus className="w-4 h-4" />
              Schedule Renewal Email Reminder for {editing.serviceNumber}
            </button>
          )}

          {can("services:write") && <FormActions onCancel={() => setModalOpen(false)} saving={saving} disabled={Boolean(problem)} />}
        </form>
      </RecordModal>
    </AppShell>
  );
}
