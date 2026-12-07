// A fully filled-in CM report (what the editor sends on Confirm), plus a tiny PNG maker for pictures.
import { deflateSync } from "node:zlib";
import type { CmReportData } from "../../src/shared/cmReport";

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** An RGBA PNG (8-bit, non-interlaced, Sub/Up filters mixed) drawn by `pixel(x, y)`. */
export function makePng(width: number, height: number, pixel: (x: number, y: number) => [number, number, number, number]): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  const plain = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) plain.set(pixel(x, y), y * stride + x * 4);
  for (let y = 0; y < height; y++) {
    const filter = y % 3; // 0 None, 1 Sub, 2 Up
    raw[y * (stride + 1)] = filter;
    for (let i = 0; i < stride; i++) {
      const v = plain[y * stride + i];
      const left = i >= 4 ? plain[y * stride + i - 4] : 0;
      const up = y > 0 ? plain[(y - 1) * stride + i] : 0;
      raw[y * (stride + 1) + 1 + i] = (filter === 1 ? v - left : filter === 2 ? v - up : v) & 0xff;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

export const pngDataUrl = (png: Buffer) => `data:image/png;base64,${png.toString("base64")}`;

const logo = pngDataUrl(
  makePng(240, 80, (x, y) => (x < 70 ? [29, 93, 155, 255] : y > 30 && y < 50 ? [15, 44, 89, 255] : [0, 0, 0, 0]))
);
const screenshot = pngDataUrl(
  makePng(320, 180, (x, y) => (y < 20 ? [15, 44, 89, 255] : (x + y) % 40 < 20 ? [240, 245, 250, 255] : [201, 211, 224, 255]))
);

export function sampleReport(): CmReportData {
  return {
    version: 1,
    fields: {
      docType: "TECHNICAL SERVICE & CORRECTIVE MAINTENANCE REPORT",
      title: "LAPORAN CORRECTIVE MAINTENANCE (CM)",
      product: "Network Monitoring Platform",
      subtitle:
        "Dokumentasi Penanganan Insiden, Troubleshooting, Penyesuaian Konfigurasi, & Verifikasi Operasional Sistem pada Lingkungan Produksi",
      customer: "PT Bank Contoh Sejahtera",
      division: "Divisi Teknologi Informasi",
      ticket: "CM-00012",
      execDate: "2026-12-01",
      execStart: "09:00",
      execEnd: "12:30",
      executor: "PT Virtus Technology Indonesia (Technical Support / Engineer)",
      vendor: "PT Virtus Technology Indonesia",
      h_bab1: "BAB 1. Informasi Umum & Lingkungan Sistem",
      introBab1:
        '<p>Dokumen ini merupakan laporan resmi pelaksanaan kegiatan Corrective Maintenance (CM) yang dilakukan oleh tim teknis <span class="bind" data-bind="vendor" contenteditable="false"></span> untuk solusi <span class="bind" data-bind="product" contenteditable="false"></span> di lingkungan TI <span class="bind" data-bind="customer" contenteditable="false"></span>.</p>',
      h_1_1: "1.1 Identitas Sistem & Lingkungan Terdampak",
      severity: "P2",
      method: "remote",
      components: "Collector agent, message queue (RabbitMQ), dashboard service",
      versions: "NMP v5.2.1  |  RabbitMQ v3.12.4",
      environment: "RHEL 9.3 on VMware vSphere 8 — Production",
      team: "Tim Operasional Jaringan",
      h_1_2: "1.2 Daftar Server / Instance / Komponen Terdampak",
      h_bab2: "BAB 2. Ringkasan Eksekutif & Detail Aktivitas",
      h_2_1: "2.1 Kronologi Pelaksanaan (Activity Timeline)",
      h_2_2: "2.2 Deskripsi Masalah / Kebutuhan & Dampak Operasional",
      problem:
        "<p>• Gejala / Permintaan Awal: dashboard tidak menampilkan data sejak 07:40 WIB, collector melaporkan <b>queue full</b>.</p><p>• Layanan Terdampak: modul pengumpulan metrik jaringan.</p><p>• Dampak Operasional: pemantauan jaringan cabang tertunda ±3 jam; layanan inti tetap berjalan normal.</p>",
      h_bab3: "BAB 3. Analisis Akar Masalah (Root Cause Analysis)",
      h_3_1: "3.1 Temuan Teknis & Hasil Investigasi",
      findingsIntro: "Berdasarkan hasil analisis log sistem, pemeriksaan konfigurasi, dan validasi konektivitas di lapangan, ditemukan beberapa hal berikut:",
      findings:
        "<li>Analisis Log &amp; Status Service: log RabbitMQ menunjukkan <i>disk alarm</i> pada node mq-01 (free disk &lt; 2 GB).</li><li>Validasi Konfigurasi: retensi log aplikasi tidak aktif sejak upgrade terakhir, sehingga partisi /var penuh.</li><li>Ruang Lingkup Isolasi: penanganan hanya pada node mq-01, tanpa restart layanan lain.</li>",
      h_3_2: "3.2 Kesimpulan Root Cause",
      rootCause: "Partisi /var pada node mq-01 penuh karena rotasi log tidak aktif setelah upgrade, memicu disk alarm RabbitMQ dan menahan antrean metrik.",
      h_bab4: "BAB 4. Langkah Penanganan & Perbaikan (Corrective Action)",
      h_4_1: "4.1 Tahapan Eksekusi Perbaikan / Konfigurasi",
      h_4_2: "4.2 Verifikasi & Pengujian Pasca-Perbaikan (Post-Check)",
      h_bab5: "BAB 5. Dokumentasi / Screenshot Pendukung",
      shotsIntro: "Berikut adalah bukti tangkapan layar (screenshot) kondisi sebelum, proses penanganan, dan hasil verifikasi akhir:",
      h_bab6: "BAB 6. Rekomendasi Pencegahan & Tindak Lanjut",
      recsIntro:
        '<p>Untuk menjaga kestabilan sistem dan mencegah berulangnya kendala serupa di masa mendatang, <span class="bind" data-bind="vendor" contenteditable="false"></span> merekomendasikan:</p>',
      recommendations:
        "<li>Aktifkan kembali logrotate harian dengan retensi 14 hari.</li><li>Tambahkan alert kapasitas disk 80% pada monitoring.</li><li>Informasikan rencana upgrade kepada tim support sebelum eksekusi.</li>",
      h_bab7: "BAB 7. Lembar Pengesahan & Penutupan Pekerjaan (Sign-Off)",
      signoffIntro:
        '<p>Dengan ditandatanganinya dokumen ini, para pihak menyatakan bahwa pekerjaan Corrective Maintenance pada sistem <span class="bind" data-bind="product" contenteditable="false"></span> telah selesai dilaksanakan dengan baik.</p>',
      approverOrg: "PT Bank Contoh Sejahtera",
      vendorSignName: "Rizky Pratama",
      vendorSignRole: "System Engineer",
      vendorSignDate: "2026-12-01",
      custSignName: "Dewi Lestari",
      custSignRole: "IT Operations Lead",
      custSignDate: "",
    },
    images: { logoCustomer: logo, logoVendor: logo, signatureVendor: "", signatureCustomer: "" },
    tables: {
      revisions: [
        { version: "0.1", date: "2026-12-01", author: "Rizky Pratama", role: "System Engineer", notes: "Draft awal laporan Corrective Maintenance" },
        { version: "1.0", date: "2026-12-01", author: "Rizky Pratama", role: "System Engineer", notes: "Dokumen final laporan Corrective Maintenance" },
      ],
      servers: [
        { host: "mq-01", ip: "10.20.1.11 : 5672", role: "Message queue", status: "Normal / Active" },
        { host: "collector-01", ip: "10.20.1.21 : 9000", role: "Collector agent", status: "Normal / Active" },
      ],
      timeline: [
        { time: "2026-12-01T07:40", party: "Tim IT Customer", activity: "Laporan insiden diterima oleh tim support." },
        { time: "2026-12-01T09:00", party: "PT Virtus Tech.", activity: "Remote session, pengecekan log dan status service." },
        { time: "2026-12-01T11:45", party: "PT Virtus Tech.", activity: "Pembersihan partisi /var dan aktivasi logrotate." },
        { time: "2026-12-01T12:30", party: "VTI & Customer", activity: "Verifikasi dashboard dan konfirmasi penyelesaian." },
      ],
      actions: [
        { target: "Backup", detail: "Backup konfigurasi RabbitMQ dan logrotate sebelum perubahan.", status: "Done" },
        { target: "mq-01 /var", detail: "Arsip dan hapus log lama (18 GB), aktifkan kembali logrotate harian.", status: "Done" },
        { target: "RabbitMQ", detail: "Clear disk alarm, pastikan antrean kembali diproses.", status: "Done" },
      ],
      postcheck: [
        { param: "Status Service & Konektivitas", expected: "Seluruh service berjalan normal", result: "OK" },
        { param: "Fungsionalitas Utama", expected: "Data metrik masuk ke dashboard", result: "OK" },
        { param: "Alerting & Notifikasi", expected: "Alert kapasitas disk aktif", result: "N/A" },
      ],
      shots: [
        { image: screenshot, caption: "Gambar 5.1 — Disk alarm pada mq-01 sebelum penanganan" },
        { image: screenshot, caption: "Gambar 5.2 — Dashboard kembali normal" },
      ],
    },
  };
}
