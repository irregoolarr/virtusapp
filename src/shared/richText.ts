// The CM report editor stores some fields as a small HTML subset (p, div, br, b/strong, i/em, u,
// ul/ol/li, span.bind). This turns that into paragraphs and list items of styled runs, without a DOM.

export interface RichRun {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

export interface RichBlock {
  /** "li" blocks carry the bullet ("•" or "1.") and their list depth. */
  kind: "p" | "li";
  bullet?: string;
  depth: number;
  runs: RichRun[];
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", ndash: "\u2013", mdash: "\u2014", bull: "\u2022", hellip: "\u2026" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const cp = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const BLOCK_TAGS = new Set(["p", "div", "li", "ul", "ol", "h1", "h2", "h3", "h4", "blockquote"]);

/** Plain text of a rich value (tags removed, whitespace collapsed). */
export function richToPlain(html: string, binds: Record<string, string> = {}): string {
  return parseRich(html, binds)
    .map((b) => (b.bullet ? `${b.bullet} ` : "") + b.runs.map((r) => r.text).join(""))
    .join("\n")
    .trim();
}

export function parseRich(html: string, binds: Record<string, string> = {}): RichBlock[] {
  const blocks: RichBlock[] = [];
  const lists: Array<{ ordered: boolean; n: number }> = [];
  let bold = 0;
  let italic = 0;
  let underline = 0;
  let current: RichBlock | null = null;
  let skipDepth = 0;

  const flush = () => {
    if (current) {
      // Trim whitespace at the edges of the block.
      const runs = current.runs;
      while (runs.length && !runs[0].text.replace(/^[ ]+/, "")) runs.shift();
      if (runs.length) runs[0].text = runs[0].text.replace(/^[ ]+/, "");
      while (runs.length && !runs[runs.length - 1].text.replace(/[ ]+$/, "")) runs.pop();
      if (runs.length) runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/[ ]+$/, "");
      if (runs.length || current.kind === "li") blocks.push(current);
    }
    current = null;
  };
  const block = (): RichBlock => (current ??= { kind: "p", depth: lists.length, runs: [] });
  const addText = (text: string) => {
    if (!text) return;
    const b = block();
    const last = b.runs[b.runs.length - 1];
    const style = { bold: bold > 0, italic: italic > 0, underline: underline > 0 };
    // Collapse a space that follows a space (HTML whitespace rules).
    if (text.startsWith(" ") && (!last || /[ \n]$/.test(last.text))) text = text.replace(/^ +/, "");
    if (!text) return;
    if (last && last.bold === style.bold && last.italic === style.italic && last.underline === style.underline) last.text += text;
    else b.runs.push({ text, ...style });
  };

  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>|<!--[\s\S]*?-->|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const [, closing, rawTag, attrs, rawText] = m;
    if (rawText !== undefined) {
      if (skipDepth) continue;
      // HTML whitespace collapses to one space; a non-breaking space stays (it keeps words together).
      addText(decodeEntities(rawText.replace(/[ \t\r\n\f]+/g, " ")));
      continue;
    }
    if (!rawTag) continue;
    const tag = rawTag.toLowerCase();
    if (tag === "script" || tag === "style") {
      skipDepth += closing ? -1 : 1;
      skipDepth = Math.max(0, skipDepth);
      continue;
    }
    if (skipDepth) continue;
    if (tag === "br") {
      const b = block();
      const last = b.runs[b.runs.length - 1];
      if (last) last.text = last.text.replace(/ +$/, "") + "\n";
      else b.runs.push({ text: "\n", bold: bold > 0, italic: italic > 0, underline: underline > 0 });
      continue;
    }
    if (BLOCK_TAGS.has(tag)) {
      if (!closing) {
        if (tag === "ul" || tag === "ol") {
          flush();
          lists.push({ ordered: tag === "ol", n: 0 });
        } else if (tag === "li") {
          flush();
          const list = lists[lists.length - 1];
          if (list) list.n += 1;
          current = { kind: "li", bullet: list?.ordered ? `${list.n}.` : "\u2022", depth: Math.max(1, lists.length), runs: [] };
        } else {
          // A div / p inside a list item continues that item.
          if (current?.kind === "li" && current.runs.length === 0) continue;
          flush();
        }
      } else {
        if (tag === "ul" || tag === "ol") {
          flush();
          lists.pop();
        } else flush();
      }
      continue;
    }
    if (tag === "b" || tag === "strong") bold += closing ? -1 : 1;
    else if (tag === "i" || tag === "em") italic += closing ? -1 : 1;
    else if (tag === "u") underline += closing ? -1 : 1;
    else if (tag === "span" && !closing) {
      const bind = /data-bind\s*=\s*"([^"]*)"/i.exec(attrs)?.[1];
      if (bind) addText(binds[bind] ?? "");
    }
    bold = Math.max(0, bold);
    italic = Math.max(0, italic);
    underline = Math.max(0, underline);
  }
  flush();
  // Trailing hard breaks inside a block add nothing.
  for (const b of blocks) {
    const last = b.runs[b.runs.length - 1];
    if (last) last.text = last.text.replace(/\n+$/, "");
  }
  return blocks;
}
