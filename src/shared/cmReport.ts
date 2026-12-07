// CM report (Laporan Corrective Maintenance): the data the report editor (src/report/cm-report.html)
// stores, what must be filled in before Confirm turns it into a PDF, and the API schema.
// Used by the report page in the browser and by the server, so both check the same rules.
import { z } from "zod";
import { richToPlain } from "./richText";

export const CM_TABLES = ["revisions", "servers", "timeline", "actions", "postcheck", "shots"] as const;
export type CmTable = (typeof CM_TABLES)[number];
export type CmRow = Record<string, string>;

/** What the editor's `getData()` returns. Rich fields hold a small HTML subset; dates are ISO strings. */
export interface CmReportData {
  version?: number;
  updatedAt?: string;
  fields: Record<string, string>;
  images: Record<string, string>;
  tables: Partial<Record<CmTable, CmRow[]>>;
}

type ValueKind = "text" | "rich" | "date" | "time" | "datetime" | "choice";

interface FieldDef {
  key: string;
  label: string;
  kind?: ValueKind;
  optional?: boolean;
  /** Standard template text (cover titles, headings, opening paragraphs): locked in the app's editor. */
  fixed?: boolean;
}

/** Every field of the report, in document order. */
export const CM_FIELDS: FieldDef[] = [
  { key: "docType", label: "Cover: document type", fixed: true },
  { key: "title", label: "Cover: report title", fixed: true },
  { key: "product", label: "Solusi / Produk" },
  { key: "subtitle", label: "Cover: subtitle", fixed: true },
  { key: "customer", label: "End User / Customer" },
  { key: "division", label: "Divisi / Unit Kerja" },
  { key: "ticket", label: "Nomor Tiket / Referensi CM" },
  { key: "execDate", label: "Tanggal Pelaksanaan", kind: "date" },
  { key: "execStart", label: "Jam mulai pelaksanaan", kind: "time" },
  { key: "execEnd", label: "Jam selesai pelaksanaan", kind: "time" },
  { key: "executor", label: "Pelaksana Teknis" },
  { key: "vendor", label: "Disusun oleh (vendor)" },
  { key: "h_bab1", label: "Judul BAB 1", fixed: true },
  { key: "introBab1", label: "BAB 1: paragraf pembuka", kind: "rich", fixed: true },
  { key: "h_1_1", label: "Judul 1.1", fixed: true },
  { key: "severity", label: "1.1 Kategori Severity / Prioritas", kind: "choice" },
  { key: "method", label: "1.1 Metode Pelaksanaan (Remote / Onsite)", kind: "choice" },
  { key: "components", label: "1.1 Komponen / Modul Terdampak" },
  { key: "versions", label: "1.1 Versi Produk / Software" },
  { key: "environment", label: "1.1 Sistem Operasi & Environment" },
  { key: "team", label: "1.1 Unit Kerja / Tim Terkait" },
  { key: "h_1_2", label: "Judul 1.2", fixed: true },
  { key: "h_bab2", label: "Judul BAB 2", fixed: true },
  { key: "h_2_1", label: "Judul 2.1", fixed: true },
  { key: "h_2_2", label: "Judul 2.2", fixed: true },
  { key: "problem", label: "2.2 Kondisi Awal & Dampak Operasional", kind: "rich" },
  { key: "h_bab3", label: "Judul BAB 3", fixed: true },
  { key: "h_3_1", label: "Judul 3.1", fixed: true },
  { key: "findingsIntro", label: "3.1 Paragraf pembuka", fixed: true },
  { key: "findings", label: "3.1 Temuan Teknis & Hasil Investigasi", kind: "rich" },
  { key: "h_3_2", label: "Judul 3.2", fixed: true },
  { key: "rootCause", label: "3.2 Kesimpulan Root Cause" },
  { key: "h_bab4", label: "Judul BAB 4", fixed: true },
  { key: "h_4_1", label: "Judul 4.1", fixed: true },
  { key: "h_4_2", label: "Judul 4.2", fixed: true },
  { key: "h_bab5", label: "Judul BAB 5", fixed: true },
  { key: "shotsIntro", label: "BAB 5: paragraf pembuka", fixed: true },
  { key: "h_bab6", label: "Judul BAB 6", fixed: true },
  { key: "recsIntro", label: "BAB 6: paragraf pembuka", kind: "rich", fixed: true },
  { key: "recommendations", label: "BAB 6: Rekomendasi", kind: "rich" },
  { key: "h_bab7", label: "Judul BAB 7", fixed: true },
  { key: "signoffIntro", label: "BAB 7: paragraf pengesahan", kind: "rich", fixed: true },
  { key: "approverOrg", label: "BAB 7: Diperiksa & Disetujui Oleh" },
  { key: "vendorSignName", label: "BAB 7: Nama (pelaksana)" },
  { key: "vendorSignRole", label: "BAB 7: Jabatan (pelaksana)" },
  { key: "vendorSignDate", label: "BAB 7: Tanggal (pelaksana)", kind: "date" },
  { key: "custSignName", label: "BAB 7: Nama PIC Customer / Partner" },
  { key: "custSignRole", label: "BAB 7: Jabatan PIC Customer / Partner" },
  // The customer usually signs after the report is sent.
  { key: "custSignDate", label: "BAB 7: Tanggal (customer)", kind: "date", optional: true },
];

interface ColumnDef {
  key: string;
  label: string;
  kind?: ValueKind | "image";
}

export const CM_TABLE_DEFS: Record<CmTable, { label: string; row: string; min: number; columns: ColumnDef[] }> = {
  revisions: {
    label: "Riwayat Revisi",
    row: "revision",
    min: 1,
    columns: [
      { key: "version", label: "Versi" },
      { key: "date", label: "Tanggal", kind: "date" },
      { key: "author", label: "Penulis / Engineer" },
      { key: "role", label: "Jabatan" },
      { key: "notes", label: "Keterangan Perubahan" },
    ],
  },
  servers: {
    label: "1.2 Server / Instance Terdampak",
    row: "server",
    min: 1,
    columns: [
      { key: "host", label: "Hostname / Nama Instance" },
      { key: "ip", label: "IP Address / Port" },
      { key: "role", label: "Peran / Modul" },
      { key: "status", label: "Status Akhir" },
    ],
  },
  timeline: {
    label: "2.1 Kronologi Pelaksanaan",
    row: "activity",
    min: 1,
    columns: [
      { key: "time", label: "Tanggal & Waktu", kind: "datetime" },
      { key: "party", label: "Pihak Terkait" },
      { key: "activity", label: "Aktivitas / Kejadian" },
    ],
  },
  actions: {
    label: "4.1 Tahapan Eksekusi Perbaikan",
    row: "step",
    min: 1,
    columns: [
      { key: "target", label: "Komponen / Target" },
      { key: "detail", label: "Detail Tindakan" },
      { key: "status", label: "Status" },
    ],
  },
  postcheck: {
    label: "4.2 Verifikasi Pasca-Perbaikan",
    row: "test",
    min: 1,
    columns: [
      { key: "param", label: "Parameter Pengujian" },
      { key: "expected", label: "Hasil yang Diharapkan" },
      { key: "result", label: "Hasil Aktual (OK / N/A)", kind: "choice" },
    ],
  },
  shots: {
    label: "BAB 5 Screenshot",
    row: "screenshot",
    min: 0,
    columns: [
      { key: "image", label: "gambar", kind: "image" },
      { key: "caption", label: "keterangan" },
    ],
  },
};

/** Keys of the standard template text, which the app's editor locks. */
export const CM_FIXED_FIELDS = CM_FIELDS.filter((f) => f.fixed).map((f) => f.key);

/** Logos and signatures: optional (an empty slot prints as blank space). */
export const CM_IMAGE_KEYS = ["logoCustomer", "logoVendor", "signatureVendor", "signatureCustomer"] as const;

export const CM_CHOICES: Record<string, Array<{ value: string; label: string }>> = {
  severity: [
    { value: "P1", label: "Critical (P1)" },
    { value: "P2", label: "High (P2)" },
    { value: "P3", label: "Medium (P3)" },
    { value: "P4", label: "Low (P4)" },
  ],
  method: [
    { value: "remote", label: "Remote Session" },
    { value: "onsite", label: "Onsite" },
  ],
  result: [
    { value: "OK", label: "OK" },
    { value: "N/A", label: "N/A" },
  ],
};

/** Ticket priority → the report's severity box. */
export const CM_SEVERITY_BY_PRIORITY: Record<string, string> = { Critical: "P1", High: "P2", Medium: "P3", Low: "P4" };

// Template text that still has to be replaced (the editor's "[ … ]" hints).
const PLACEHOLDERS = [
  "[Nama Solusi / Produk / Sistem]", "[Nama Perusahaan Customer]", "[Divisi Teknologi Informasi / Operasional Sistem]",
  "[CM-VTI-2026-XXXX / INC-CUST-XXXX]", "[Sebutkan komponen aplikasi, server, agent, database, atau modul yang terdampak]",
  "[Nama Produk vX.X.X | Komponen Pendukung vX.X.X]", "[RHEL / Windows Server / VMware / Cloud — Production / DR]",
  "[Divisi Teknologi Informasi / Tim Operasional Customer]",
  "[Jelaskan kendala teknis, error message, atau kebutuhan penyesuaian pasca-perubahan environment]",
  "[Jelaskan modul/service spesifik yang terganggu atau memerlukan penyesuaian]",
  "[Jelaskan dampak terhadap operasional bisnis/monitoring serta memastikan layanan inti lainnya tetap berjalan normal]",
  "[Jelaskan hasil pemeriksaan error log, status daemon/service, atau parameter koneksi]",
  "[Jelaskan ketidaksesuaian konfigurasi, perubahan versi/platform, hak akses, atau resource sistem]",
  "[Jelaskan batasan penanganan agar tidak memengaruhi komponen atau sistem produksi lain yang berjalan normal]",
  "[Tuliskan ringkasan akar penyebab teknis secara lugas dan jelas di sini]",
  "[Rekomendasi terkait standarisasi parameter sistem, hak akses, atau prosedur perubahan]",
  "[Rekomendasi pengecekan kapasitas CPU, Memory, Disk, dan rotasi log secara berkala]",
  "[Menginformasikan rencana perubahan infrastruktur/aplikasi kepada tim support sebelum eksekusi]",
  "[Isi rencana pekerjaan lanjutan / batch berikutnya jika bersifat bertahap]", "[Nama Customer / Partner]",
  "[Nama Engineer / Technical Lead VTI]", "[System Engineer / Technical Consultant]", "[Nama PIC Customer / Partner]", "[Jabatan PIC]",
  "[Nama Engineer VTI]", "[Hostname_01 / Instance_01]", "[10.xxx.xxx.xxx : XXXX]", "[Primary Server / Agent]",
  "[Hostname_02 / Instance_02]", "[Secondary / Target DB]", "[Hostname_03 / Instance_03]", "[Additional Node / Service]",
  "[Tim IT Customer]", "[Backup / Persiapan]", "[Melakukan backup konfigurasi eksisting sebelum perubahan dilakukan]",
  "[Validasi Prasyarat]", "[Memastikan port jaringan, credential, dan prasyarat teknis telah terpenuhi]", "[Eksekusi Utama]",
  "[Melakukan perbaikan, restart service, atau re-konfigurasi modul terdampak]", "[Validasi Data / Layanan]",
  "[Memastikan layanan kembali beroperasi normal dan data/metrik ter-update]", "[Keterangan gambar]",
];
const squash = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
const PLACEHOLDER_SET = PLACEHOLDERS.map(squash);

/** Still holds a template hint such as "[Nama Perusahaan Customer]" or an "xxx" / "XXXX" mask? */
export function hasPlaceholder(text: string): boolean {
  const t = squash(text);
  return PLACEHOLDER_SET.some((p) => t.includes(p)) || /\[[^\]]*x{3,}[^\]]*\]/i.test(text);
}

const PATTERNS: Partial<Record<ValueKind, RegExp>> = {
  date: /^\d{4}-\d{2}-\d{2}$/,
  time: /^\d{2}:\d{2}$/,
  datetime: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/,
};

/** Empty, or still the template's hint? */
export function isUnfilled(value: string | undefined, kind: ValueKind = "text"): boolean {
  const v = value ?? "";
  if (PATTERNS[kind]) return !PATTERNS[kind]!.test(v);
  const text = kind === "rich" ? richToPlain(v) : v;
  return !text.trim() || hasPlaceholder(text);
}

/** Where a missing value is, so the editor can highlight it. */
export type CmTarget =
  | { kind: "field"; key: string }
  | { kind: "table"; table: CmTable }
  | { kind: "cell"; table: CmTable; row: number; col: string };

export interface CmProblem {
  label: string;
  target: CmTarget;
}

/** Everything that still has to be filled in before the report can be confirmed (empty = ready). */
export function cmReportProblems(data: CmReportData): CmProblem[] {
  const problems: CmProblem[] = [];
  const fields = data.fields ?? {};
  for (const f of CM_FIELDS) {
    if (f.optional) continue;
    if (isUnfilled(fields[f.key], f.kind)) problems.push({ label: f.label, target: { kind: "field", key: f.key } });
  }
  for (const table of CM_TABLES) {
    const def = CM_TABLE_DEFS[table];
    const rows = data.tables?.[table] ?? [];
    if (rows.length < def.min) {
      problems.push({ label: `${def.label}: add at least one ${def.row}`, target: { kind: "table", table } });
      continue;
    }
    rows.forEach((row, i) => {
      for (const col of def.columns) {
        const missing = col.kind === "image" ? !String(row[col.key] ?? "").startsWith("data:image/") : isUnfilled(row[col.key], col.kind);
        if (missing) {
          problems.push({
            label: `${def.label}, ${def.row} ${i + 1}: ${col.label}${col.kind === "image" ? " (add a picture or delete the row)" : ""}`,
            target: { kind: "cell", table, row: i, col: col.key },
          });
        }
      }
    });
  }
  return problems;
}

export interface CmChecklistItem {
  label: string;
  target: CmTarget;
  /** missing: empty or still a template hint; optional: may stay empty. */
  state: "done" | "missing" | "optional";
  /** For tables: what is still missing in it. */
  detail?: string;
}

/**
 * What has to be filled in, in document order, with how far each part is (the report editor's checklist):
 * every field that isn't fixed template text, and every table.
 */
export function cmChecklist(data: CmReportData): CmChecklistItem[] {
  const problems = cmReportProblems(data);
  const items: CmChecklistItem[] = [];
  for (const f of CM_FIELDS) {
    if (f.fixed) continue;
    const missing = problems.some((p) => p.target.kind === "field" && p.target.key === f.key);
    const empty = f.optional && isUnfilled((data.fields ?? {})[f.key], f.kind);
    items.push({ label: f.label, target: { kind: "field", key: f.key }, state: missing ? "missing" : empty ? "optional" : "done" });
  }
  for (const table of CM_TABLES) {
    const def = CM_TABLE_DEFS[table];
    const mine = problems.filter((p) => p.target.kind !== "field" && p.target.table === table);
    const rows = data.tables?.[table]?.length ?? 0;
    const first = mine.find((p) => p.target.kind === "cell") ?? mine[0];
    items.push({
      label: def.label,
      target: first?.target ?? { kind: "table", table },
      state: mine.length ? "missing" : rows === 0 && def.min === 0 ? "optional" : "done",
      detail: mine.length
        ? `${mine.length} value${mine.length === 1 ? "" : "s"} missing`
        : `${rows} ${def.row}${rows === 1 ? "" : "s"}`,
    });
  }
  return items;
}

/** Short resolution text for the ticket, taken from the confirmed report. */
export function cmResolutionSummary(data: CmReportData, pdfFileName: string): string {
  const f = data.fields ?? {};
  const actions = (data.tables?.actions ?? []).map((a, i) => `${i + 1}. ${a.target}: ${a.detail}${a.status ? ` (${a.status})` : ""}`);
  const checks = data.tables?.postcheck ?? [];
  const ok = checks.filter((c) => c.result === "OK").length;
  const text = [
    `Root cause: ${(f.rootCause ?? "").trim()}`,
    actions.length ? `\nCorrective action:\n${actions.join("\n")}` : "",
    checks.length ? `\nPost-check: ${ok} of ${checks.length} OK` : "",
    `\nCM report: ${pdfFileName}`,
  ]
    .filter(Boolean)
    .join("\n");
  return text.length > 5000 ? `${text.slice(0, 4990)}…` : text;
}

// ---- API schema ----------------------------------------------------------------------------

const MAX_PICTURE = 12_000_000; // characters of a data: URL (~9 MB picture)
const picture = z
  .string()
  .max(MAX_PICTURE, "A picture is too large (max ~9 MB)")
  .refine((v) => v === "" || /^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=]+$/i.test(v), "Pictures must be PNG or JPEG");
const row = z.record(z.string().max(MAX_PICTURE));
const rows = z.array(row).max(200);

export const cmReportDataSchema = z.object({
  version: z.number().optional(),
  updatedAt: z.string().optional(),
  fields: z.record(z.string().max(100_000)),
  images: z.record(picture).default({}),
  tables: z
    .object({
      revisions: rows,
      servers: rows,
      timeline: rows,
      actions: rows,
      postcheck: rows,
      shots: z.array(z.object({ image: picture.default(""), caption: z.string().max(2000).default("") })).max(60),
    })
    .partial()
    .default({}),
});

export const cmReportSaveSchema = z.object({ data: cmReportDataSchema });
export const cmReportConfirmSchema = z.object({ data: cmReportDataSchema, notifyCustomer: z.boolean().default(false) });
