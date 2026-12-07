// A minimal PDF 1.4 writer: pages of drawing operators, the four Helvetica fonts and images.
import { deflateSync } from "node:zlib";
import { FONT_NAMES, pdfString, type FontKey } from "./fonts";
import type { PdfImage } from "./images";

export interface PdfPage {
  /** Content stream operators (PDF coordinates: origin bottom-left, points). */
  ops: string[];
  /** Image keys used on the page (see `images`). */
  images: Set<string>;
}

export interface PdfInfo {
  title: string;
  author?: string;
  subject?: string;
}

export const FONT_RESOURCE: Record<FontKey, string> = { R: "F1", B: "F2", I: "F3", BI: "F4" };

const latin1 = (s: string) => Buffer.from(s, "latin1");

function pdfDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

export function buildPdf(pages: PdfPage[], images: Map<string, PdfImage>, size: { width: number; height: number }, info: PdfInfo): Buffer {
  const objects: Buffer[] = [];
  const add = (body: Buffer | string): number => {
    objects.push(typeof body === "string" ? latin1(body) : body);
    return objects.length;
  };
  const reserve = () => add("");
  const set = (n: number, body: Buffer | string) => (objects[n - 1] = typeof body === "string" ? latin1(body) : body);
  const stream = (dict: string, data: Buffer) =>
    Buffer.concat([latin1(`<< ${dict} /Length ${data.length} >>\nstream\n`), data, latin1("\nendstream")]);

  const catalog = reserve();
  const pagesRoot = reserve();
  const fonts = (Object.keys(FONT_NAMES) as FontKey[]).map(
    (k) => [FONT_RESOURCE[k], add(`<< /Type /Font /Subtype /Type1 /BaseFont /${FONT_NAMES[k]} /Encoding /WinAnsiEncoding >>`)] as const
  );
  const fontDict = fonts.map(([name, n]) => `/${name} ${n} 0 R`).join(" ");

  const imageRefs = new Map<string, number>();
  for (const [key, img] of images) {
    const dims = `/Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /BitsPerComponent 8`;
    if (img.kind === "jpeg") {
      const cs = img.components === 1 ? "/DeviceGray" : img.components === 4 ? "/DeviceCMYK" : "/DeviceRGB";
      const decode = img.invertCmyk ? " /Decode [1 0 1 0 1 0 1 0]" : "";
      imageRefs.set(key, add(stream(`${dims} /ColorSpace ${cs}${decode} /Filter /DCTDecode`, img.bytes)));
    } else {
      const smask = img.alpha ? add(stream(`${dims} /ColorSpace /DeviceGray /Filter /FlateDecode`, deflateSync(img.alpha))) : null;
      const cs = img.gray ? "/DeviceGray" : "/DeviceRGB";
      imageRefs.set(key, add(stream(`${dims} /ColorSpace ${cs} /Filter /FlateDecode${smask ? ` /SMask ${smask} 0 R` : ""}`, deflateSync(img.pixels))));
    }
  }

  const kids: number[] = [];
  for (const page of pages) {
    const content = add(stream("/Filter /FlateDecode", deflateSync(latin1(page.ops.join("\n")))));
    const xobjects = [...page.images].map((k) => `/${k} ${imageRefs.get(k)} 0 R`).join(" ");
    kids.push(
      add(
        `<< /Type /Page /Parent ${pagesRoot} 0 R /MediaBox [0 0 ${size.width} ${size.height}] ` +
          `/Resources << /Font << ${fontDict} >>${xobjects ? ` /XObject << ${xobjects} >>` : ""} /ProcSet [/PDF /Text /ImageB /ImageC] >> ` +
          `/Contents ${content} 0 R >>`
      )
    );
  }
  set(pagesRoot, `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`);
  set(catalog, `<< /Type /Catalog /Pages ${pagesRoot} 0 R >>`);
  const infoRef = add(
    `<< /Title ${pdfString(info.title)}${info.author ? ` /Author ${pdfString(info.author)}` : ""}` +
      `${info.subject ? ` /Subject ${pdfString(info.subject)}` : ""} /Producer (VirtusMS) /CreationDate (${pdfDate(new Date())}) >>`
  );

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  let offset = chunks[0].length;
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(offset);
    const chunk = Buffer.concat([latin1(`${i + 1} 0 obj\n`), body, latin1("\nendobj\n")]);
    chunks.push(chunk);
    offset += chunk.length;
  });
  const xref =
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
    offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("") +
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${infoRef} 0 R >>\nstartxref\n${offset}\n%%EOF\n`;
  chunks.push(latin1(xref));
  return Buffer.concat(chunks);
}
