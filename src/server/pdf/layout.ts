// Page layout for the PDF: top-down coordinates, word wrapping of styled text, page breaks,
// and tables whose rows move to (or split across) the next page with the header repeated.
import { FONT_RESOURCE, type PdfPage } from "./document";
import { pdfString, textWidth, type FontKey } from "./fonts";

export type RGB = readonly [number, number, number];
export const rgb = (hex: string): RGB => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const fmt = (n: number) => (Math.round(n * 100) / 100).toString();
const color = (c: RGB) => c.map(fmt).join(" ");

/** A run of text in one style. */
export interface Run {
  text: string;
  font: FontKey;
  color?: RGB;
  underline?: boolean;
}

export interface LineSeg extends Run {
  width: number;
}
export interface Line {
  segs: LineSeg[];
  width: number;
}

export const styleFont = (bold: boolean, italic: boolean): FontKey => (bold ? (italic ? "BI" : "B") : italic ? "I" : "R");

// ---- Word wrapping ---------------------------------------------------------------------

type Piece = Run & { width: number };
type Token = { kind: "word"; pieces: Piece[]; width: number } | { kind: "space"; width: number } | { kind: "break" };

function tokenize(runs: Run[], size: number): Token[] {
  const tokens: Token[] = [];
  let word: Extract<Token, { kind: "word" }> | null = null;
  for (const run of runs) {
    for (const part of run.text.split(/(\n| +)/)) {
      if (part === "") continue;
      if (part === "\n") {
        word = null;
        tokens.push({ kind: "break" });
      } else if (part.startsWith(" ")) {
        word = null;
        tokens.push({ kind: "space", width: textWidth(" ", run.font, size) });
      } else {
        const piece = { ...run, text: part, width: textWidth(part, run.font, size) };
        if (word) {
          word.pieces.push(piece);
          word.width += piece.width;
        } else {
          word = { kind: "word", pieces: [piece], width: piece.width };
          tokens.push(word);
        }
      }
    }
  }
  return tokens;
}

/** Break a word that is wider than a whole line into chunks that fit. */
function splitWord(word: Extract<Token, { kind: "word" }>, maxWidth: number, size: number): Piece[][] {
  const chunks: Piece[][] = [];
  let current: Piece[] = [];
  let width = 0;
  for (const piece of word.pieces) {
    for (const ch of piece.text) {
      const w = textWidth(ch, piece.font, size);
      if (width + w > maxWidth && width > 0) {
        chunks.push(current);
        current = [];
        width = 0;
      }
      const last = current[current.length - 1];
      if (last && last.font === piece.font && last.color === piece.color && last.underline === piece.underline) {
        last.text += ch;
        last.width += w;
      } else current.push({ ...piece, text: ch, width: w });
      width += w;
    }
  }
  if (current.length) chunks.push(current);
  return chunks;
}

/** Wrap styled runs to `maxWidth` points. "\n" forces a line break. Always returns at least one line. */
export function wrap(runs: Run[], maxWidth: number, size: number): Line[] {
  const lines: Line[] = [];
  let line: Line = { segs: [], width: 0 };
  let pendingSpace: { width: number } | null = null;
  const push = (p: Piece) => {
    const last = line.segs[line.segs.length - 1];
    if (last && last.font === p.font && last.color === p.color && last.underline === p.underline) {
      last.text += p.text;
      last.width += p.width;
    } else line.segs.push({ ...p });
    line.width += p.width;
  };
  const newLine = () => {
    lines.push(line);
    line = { segs: [], width: 0 };
    pendingSpace = null;
  };

  for (const token of tokenize(runs, size)) {
    if (token.kind === "break") newLine();
    else if (token.kind === "space") {
      if (line.segs.length) pendingSpace = token;
    } else {
      const spaceWidth: number = pendingSpace ? (pendingSpace as { width: number }).width : 0;
      if (line.segs.length && line.width + spaceWidth + token.width > maxWidth) newLine();
      if (token.width > maxWidth) {
        const chunks = splitWord(token, maxWidth, size);
        chunks.forEach((chunk, i) => {
          if (i > 0) newLine();
          chunk.forEach(push);
        });
        pendingSpace = null;
        continue;
      }
      if (line.segs.length && pendingSpace) {
        const last = line.segs[line.segs.length - 1];
        push({ text: " ", font: last.font, color: last.color, underline: last.underline, width: spaceWidth });
      }
      pendingSpace = null;
      token.pieces.forEach(push);
    }
  }
  lines.push(line);
  return lines;
}

// ---- Pages -------------------------------------------------------------------------------

export interface LayoutOptions {
  width: number;
  height: number;
  margin: number;
}

/** One page plus where its text was drawn; `y` grows downwards from the top edge. */
export class Layout {
  readonly pages: PdfPage[] = [];
  page!: PdfPage;
  y = 0;
  constructor(readonly opts: LayoutOptions) {}

  get left() {
    return this.opts.margin;
  }
  get right() {
    return this.opts.width - this.opts.margin;
  }
  get contentWidth() {
    return this.opts.width - 2 * this.opts.margin;
  }
  get top() {
    return this.opts.margin;
  }
  get bottom() {
    return this.opts.height - this.opts.margin;
  }
  get pageNumber() {
    return this.pages.length;
  }
  /** Space left on the current page. */
  get room() {
    return this.bottom - this.y;
  }

  addPage(): void {
    this.page = { ops: [], images: new Set() };
    this.pages.push(this.page);
    this.y = this.top;
  }

  /** Start a new page unless `height` still fits on this one. */
  ensure(height: number): boolean {
    if (this.y + height <= this.bottom + 0.01) return false;
    this.addPage();
    return true;
  }

  private Y = (y: number) => fmt(this.opts.height - y);

  fillRect(x: number, y: number, w: number, h: number, c: RGB, page = this.page): void {
    page.ops.push(`${color(c)} rg ${fmt(x)} ${fmt(this.opts.height - y - h)} ${fmt(w)} ${fmt(h)} re f`);
  }

  strokeRect(x: number, y: number, w: number, h: number, c: RGB, lineWidth = 0.75): void {
    this.page.ops.push(`${color(c)} RG ${fmt(lineWidth)} w [] 0 d ${fmt(x)} ${fmt(this.opts.height - y - h)} ${fmt(w)} ${fmt(h)} re S`);
  }

  line(x1: number, y1: number, x2: number, y2: number, c: RGB, lineWidth = 0.75, dash = "", page = this.page): void {
    page.ops.push(`${color(c)} RG ${fmt(lineWidth)} w [${dash}] 0 d ${fmt(x1)} ${this.Y(y1)} m ${fmt(x2)} ${this.Y(y2)} l S`);
  }

  /** Polyline (used for check marks). */
  path(points: Array<[number, number]>, c: RGB, lineWidth: number): void {
    const [first, ...rest] = points;
    this.page.ops.push(
      `${color(c)} RG ${fmt(lineWidth)} w [] 0 d 1 J 1 j ${fmt(first[0])} ${this.Y(first[1])} m ${rest.map(([x, y]) => `${fmt(x)} ${this.Y(y)} l`).join(" ")} S 0 J 0 j`
    );
  }

  /** Draw text with its baseline at `baseline`. */
  text(x: number, baseline: number, text: string, font: FontKey, size: number, c: RGB, page = this.page): void {
    if (!text) return;
    page.ops.push(`BT /${FONT_RESOURCE[font]} ${fmt(size)} Tf ${color(c)} rg 1 0 0 1 ${fmt(x)} ${fmt(this.opts.height - baseline)} Tm ${pdfString(text)} Tj ET`);
  }

  /** Draw a wrapped line inside a box of `boxWidth` starting at `x`; `top` is the top of the line box. */
  drawLine(line: Line, x: number, top: number, size: number, lineHeight: number, c: RGB, align: "left" | "center" | "right" = "left", boxWidth = 0): void {
    let cx = align === "center" ? x + (boxWidth - line.width) / 2 : align === "right" ? x + boxWidth - line.width : x;
    const baseline = top + (lineHeight - size) / 2 + size * 0.8;
    for (const seg of line.segs) {
      this.text(cx, baseline, seg.text, seg.font, size, seg.color ?? c);
      if (seg.underline && seg.text.trim()) this.line(cx, baseline + size * 0.12, cx + seg.width, baseline + size * 0.12, seg.color ?? c, size * 0.06);
      cx += seg.width;
    }
  }

  image(key: string, x: number, y: number, w: number, h: number): void {
    this.page.images.add(key);
    this.page.ops.push(`q ${fmt(w)} 0 0 ${fmt(h)} ${fmt(x)} ${fmt(this.opts.height - y - h)} cm /${key} Do Q`);
  }
}

// ---- Tables ------------------------------------------------------------------------------

/** Something stacked inside a table cell: a line of text, a row of check boxes, a picture... */
export interface CellItem {
  height: number;
  draw: (layout: Layout, x: number, y: number, innerWidth: number) => void;
}

export interface TableCell {
  items: CellItem[];
  fill?: RGB;
}

export interface TableSpec {
  widths: number[];
  header?: TableCell[];
  headerFill?: RGB;
  rows: TableCell[][];
  /** Fill for even body rows (zebra), if any. */
  stripe?: RGB;
  rowLine?: RGB;
  padX: number;
  padY: number;
  x?: number;
  /** Border around every row (a framed box). */
  frame?: RGB;
  /** Thick bar on the left edge of every row (a callout). */
  leftBar?: { color: RGB; width: number };
}

/** Text lines as cell items. */
export function textItems(lines: Line[], size: number, lineHeight: number, c: RGB, align: "left" | "center" | "right" = "left"): CellItem[] {
  return lines.map((line) => ({
    height: lineHeight,
    draw: (layout, x, y, innerWidth) => layout.drawLine(line, x, y, size, lineHeight, c, align, innerWidth),
  }));
}

export function gapItem(height: number): CellItem {
  return { height, draw: () => {} };
}

function drawRow(layout: Layout, spec: TableSpec, cells: TableCell[], heights: number, fill: RGB | undefined, x0: number, line: boolean): void {
  const total = spec.widths.reduce((a, b) => a + b, 0);
  let x = x0;
  cells.forEach((cell, i) => {
    const w = spec.widths[i];
    const f = cell.fill ?? fill;
    if (f) layout.fillRect(x, layout.y, w, heights, f);
    let y = layout.y + spec.padY;
    for (const item of cell.items) {
      item.draw(layout, x + spec.padX, y, w - 2 * spec.padX);
      y += item.height;
    }
    x += w;
  });
  if (line && spec.rowLine) layout.line(x0, layout.y + heights, x0 + total, layout.y + heights, spec.rowLine, 0.6);
  if (spec.frame) layout.strokeRect(x0, layout.y, total, heights, spec.frame, 0.6);
  if (spec.leftBar) layout.fillRect(x0, layout.y, spec.leftBar.width, heights, spec.leftBar.color);
  layout.y += heights;
}

const cellHeight = (cell: TableCell, padY: number) => cell.items.reduce((s, it) => s + it.height, 0) + 2 * padY;

/** Draw a table at the cursor, breaking pages between rows (and inside a row taller than a page). */
export function drawTable(layout: Layout, spec: TableSpec): void {
  const x0 = spec.x ?? layout.left;
  const headerHeight = spec.header ? Math.max(...spec.header.map((c) => cellHeight(c, spec.padY))) : 0;
  const drawHeader = () => {
    if (spec.header) drawRow(layout, spec, spec.header, headerHeight, spec.headerFill, x0, false);
  };
  const firstRow = spec.rows[0];
  // Keep the header with at least the first row.
  layout.ensure(headerHeight + (firstRow ? Math.min(Math.max(...firstRow.map((c) => cellHeight(c, spec.padY))), 60) : 0));
  drawHeader();

  spec.rows.forEach((row, r) => {
    const fill = spec.stripe && r % 2 === 1 ? spec.stripe : undefined;
    const height = Math.max(...row.map((c) => cellHeight(c, spec.padY)));
    if (layout.y + height <= layout.bottom + 0.01) {
      drawRow(layout, spec, row, height, fill, x0, true);
      return;
    }
    const fresh = layout.bottom - layout.top - headerHeight;
    if (height <= fresh) {
      layout.addPage();
      drawHeader();
      drawRow(layout, spec, row, height, fill, x0, true);
      return;
    }
    // Taller than a page: split the cells' items across pages.
    const rest = row.map((c) => [...c.items]);
    while (rest.some((items) => items.length)) {
      const room = layout.bottom - layout.y - 2 * spec.padY;
      if (room < 30) {
        layout.addPage();
        drawHeader();
        continue;
      }
      const taken = rest.map((items) => {
        const out: CellItem[] = [];
        let used = 0;
        while (items.length && (used + items[0].height <= room || out.length === 0)) {
          used += items[0].height;
          out.push(items.shift()!);
        }
        return out;
      });
      const part = taken.map((items, i) => ({ items, fill: row[i].fill }));
      drawRow(layout, spec, part, Math.max(...part.map((c) => cellHeight(c, spec.padY))), fill, x0, !rest.some((it) => it.length));
      if (rest.some((items) => items.length)) {
        layout.addPage();
        drawHeader();
      }
    }
  });
}
