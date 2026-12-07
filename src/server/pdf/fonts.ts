// The PDF standard fonts (Helvetica family): every PDF reader has them, so nothing is embedded.
// Text is written in WinAnsiEncoding (Windows-1252), which covers Indonesian and English text.

export type FontKey = "R" | "B" | "I" | "BI";

export const FONT_NAMES: Record<FontKey, string> = {
  R: "Helvetica",
  B: "Helvetica-Bold",
  I: "Helvetica-Oblique",
  BI: "Helvetica-BoldOblique",
};

// Glyph widths (1/1000 em) for WinAnsi codes 32..126, from the Adobe AFM files.
const ASCII_REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667,
  611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833,
  556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const ASCII_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667,
  611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889,
  611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

// [code, regular, bold] for Windows-1252 0x80..0xFF.
const HIGH: Array<[number, number, number]> = [
  [0x80, 556, 556], [0x82, 222, 278], [0x83, 556, 556], [0x84, 333, 500], [0x85, 1000, 1000], [0x86, 556, 556], [0x87, 556, 556],
  [0x88, 333, 333], [0x89, 1000, 1000], [0x8a, 667, 667], [0x8b, 333, 333], [0x8c, 1000, 1000], [0x8e, 611, 611], [0x91, 222, 278],
  [0x92, 222, 278], [0x93, 333, 500], [0x94, 333, 500], [0x95, 350, 350], [0x96, 556, 556], [0x97, 1000, 1000], [0x98, 333, 333],
  [0x99, 1000, 1000], [0x9a, 500, 556], [0x9b, 333, 333], [0x9c, 944, 944], [0x9e, 500, 500], [0x9f, 667, 667],
  [0xa0, 278, 278], [0xa1, 333, 333], [0xa2, 556, 556], [0xa3, 556, 556], [0xa4, 556, 556], [0xa5, 556, 556], [0xa6, 260, 280],
  [0xa7, 556, 556], [0xa8, 333, 333], [0xa9, 737, 737], [0xaa, 370, 370], [0xab, 556, 556], [0xac, 584, 584], [0xad, 333, 333],
  [0xae, 737, 737], [0xaf, 333, 333], [0xb0, 400, 400], [0xb1, 584, 584], [0xb2, 333, 333], [0xb3, 333, 333], [0xb4, 333, 333],
  [0xb5, 556, 611], [0xb6, 537, 556], [0xb7, 278, 278], [0xb8, 333, 333], [0xb9, 333, 333], [0xba, 365, 365], [0xbb, 556, 556],
  [0xbc, 834, 834], [0xbd, 834, 834], [0xbe, 834, 834], [0xbf, 611, 611],
  [0xc0, 667, 722], [0xc1, 667, 722], [0xc2, 667, 722], [0xc3, 667, 722], [0xc4, 667, 722], [0xc5, 667, 722], [0xc6, 1000, 1000],
  [0xc7, 722, 722], [0xc8, 667, 667], [0xc9, 667, 667], [0xca, 667, 667], [0xcb, 667, 667], [0xcc, 278, 278], [0xcd, 278, 278],
  [0xce, 278, 278], [0xcf, 278, 278], [0xd0, 722, 722], [0xd1, 722, 722], [0xd2, 778, 778], [0xd3, 778, 778], [0xd4, 778, 778],
  [0xd5, 778, 778], [0xd6, 778, 778], [0xd7, 584, 584], [0xd8, 778, 778], [0xd9, 722, 722], [0xda, 722, 722], [0xdb, 722, 722],
  [0xdc, 722, 722], [0xdd, 667, 667], [0xde, 667, 667], [0xdf, 611, 611],
  [0xe0, 556, 556], [0xe1, 556, 556], [0xe2, 556, 556], [0xe3, 556, 556], [0xe4, 556, 556], [0xe5, 556, 556], [0xe6, 889, 889],
  [0xe7, 500, 556], [0xe8, 556, 556], [0xe9, 556, 556], [0xea, 556, 556], [0xeb, 556, 556], [0xec, 278, 278], [0xed, 278, 278],
  [0xee, 278, 278], [0xef, 278, 278], [0xf0, 556, 611], [0xf1, 556, 611], [0xf2, 556, 611], [0xf3, 556, 611], [0xf4, 556, 611],
  [0xf5, 556, 611], [0xf6, 556, 611], [0xf7, 584, 584], [0xf8, 611, 611], [0xf9, 556, 611], [0xfa, 556, 611], [0xfb, 556, 611],
  [0xfc, 556, 611], [0xfd, 500, 556], [0xfe, 556, 611], [0xff, 500, 556],
];

function table(ascii: number[], column: 1 | 2): Uint16Array {
  const widths = new Uint16Array(256).fill(556);
  ascii.forEach((w, i) => (widths[32 + i] = w));
  for (const row of HIGH) widths[row[0]] = row[column];
  return widths;
}
const REGULAR = table(ASCII_REGULAR, 1);
const BOLD = table(ASCII_BOLD, 2);
const widthsOf = (font: FontKey) => (font === "B" || font === "BI" ? BOLD : REGULAR);

// Unicode → Windows-1252 for the 0x80..0x9F block (the rest of Latin-1 maps to itself).
const CP1252: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89,
  0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95,
  0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};
// Characters outside Windows-1252 that have a readable stand-in.
const SUBSTITUTES: Record<string, string> = {
  "\u2192": "->", "\u2190": "<-", "\u21d2": "=>", "\u2264": "<=", "\u2265": ">=", "\u2260": "!=", "\u2212": "-", "\u2010": "-",
  "\u2011": "-", "\u2012": "-", "\u2015": "-", "\u2032": "'", "\u2033": '"', "\u2713": "v", "\u2714": "v", "\u2717": "x", "\u2715": "x",
  "\u00a0": " ", "\u2002": " ", "\u2003": " ", "\u2009": " ", "\u200b": "", "\u200c": "", "\u200d": "", "\ufeff": "", "\t": "    ",
  "\u25cf": "\u2022", "\u25aa": "\u2022", "\u25e6": "\u2022", "\u2043": "-",
};

/** Text → WinAnsi bytes (unknown characters become "?"). */
export function encodeWinAnsi(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const sub = SUBSTITUTES[ch];
    if (sub !== undefined) {
      if (sub !== ch) out.push(...encodeWinAnsi(sub));
      continue;
    }
    const cp = ch.codePointAt(0)!;
    if (cp >= 32 && cp <= 126) out.push(cp);
    else if (cp >= 0xa0 && cp <= 0xff) out.push(cp);
    else if (CP1252[cp] !== undefined) out.push(CP1252[cp]);
    else if (cp >= 32) out.push(0x3f);
  }
  return out;
}

/** Width of `text` in points. */
export function textWidth(text: string, font: FontKey, size: number): number {
  const widths = widthsOf(font);
  let total = 0;
  for (const b of encodeWinAnsi(text)) total += widths[b];
  return (total * size) / 1000;
}

/** A PDF literal string `( … )` holding the WinAnsi bytes of `text`. */
export function pdfString(text: string): string {
  let s = "(";
  for (const b of encodeWinAnsi(text)) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) s += "\\" + String.fromCharCode(b);
    else if (b < 32 || b > 126) s += "\\" + b.toString(8).padStart(3, "0");
    else s += String.fromCharCode(b);
  }
  return s + ")";
}
