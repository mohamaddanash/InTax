// Splits cleaned document text into chunks for retrieval. Pure, no imports.

export type ChunkDraft = {
  chunkIndex: number;
  articleRef: string | null;
  text: string;
};

export type ChunkOptions = {
  /** Upper bound for one chunk, in characters. */
  maxChars?: number;
  /** Characters repeated from the end of the previous piece when a long article is split. */
  overlap?: number;
};

// "Article 12", "Art. 12", "المادة 12", "المادة الثانية عشرة", "Article premier"
const ARTICLE_RE = /^(?:\s*)((?:article|art\.)\s+[\w-]+|المادة\s+[\u0600-\u06FF\d-]+(?:\s+[\u0600-\u06FF]+)?)/i;

/** Normalizes whitespace and strips control characters left over from PDF extraction. */
export function cleanText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B\uFEFF]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitLong(text: string, maxChars: number, overlap: number): string[] {
  if (text.length <= maxChars) return [text];
  const pieces: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + maxChars, text.length);
    if (end < text.length) {
      // Prefer to break at a paragraph, then a sentence, then a space.
      const window = text.slice(start, end);
      const breakAt = Math.max(
        window.lastIndexOf("\n\n"),
        window.lastIndexOf(". "),
        window.lastIndexOf(".\n"),
        window.lastIndexOf("۔ "),
      );
      const spaceAt = window.lastIndexOf(" ");
      const cut = breakAt > maxChars * 0.5 ? breakAt + 1 : spaceAt > maxChars * 0.5 ? spaceAt : -1;
      if (cut > 0) end = start + cut;
    }
    pieces.push(text.slice(start, end).trim());
    if (end >= text.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return pieces.filter((p) => p.length > 0);
}

/**
 * Splits text by article headings when it has them, otherwise by paragraphs,
 * and keeps every chunk under maxChars.
 */
export function chunkText(raw: string, options: ChunkOptions = {}): ChunkDraft[] {
  const maxChars = Math.max(200, options.maxChars ?? 1500);
  const overlap = Math.min(Math.max(0, options.overlap ?? 150), Math.floor(maxChars / 3));
  const text = cleanText(raw);
  if (!text) return [];

  // Group lines into sections that start at an article heading.
  const sections: { ref: string | null; body: string }[] = [];
  let current: { ref: string | null; lines: string[] } = { ref: null, lines: [] };
  for (const line of text.split("\n")) {
    const m = ARTICLE_RE.exec(line);
    if (m) {
      if (current.lines.join("").trim()) sections.push({ ref: current.ref, body: current.lines.join("\n") });
      current = { ref: m[1].trim(), lines: [line] };
    } else {
      current.lines.push(line);
    }
  }
  if (current.lines.join("").trim()) sections.push({ ref: current.ref, body: current.lines.join("\n") });

  // Without article headings, pack paragraphs together up to maxChars.
  const packed: { ref: string | null; body: string }[] = [];
  if (sections.length === 1 && sections[0].ref === null) {
    let buf = "";
    for (const para of sections[0].body.split(/\n\n+/)) {
      if (buf && buf.length + para.length + 2 > maxChars) {
        packed.push({ ref: null, body: buf });
        buf = "";
      }
      buf = buf ? `${buf}\n\n${para}` : para;
    }
    if (buf) packed.push({ ref: null, body: buf });
  } else {
    packed.push(...sections);
  }

  const out: ChunkDraft[] = [];
  for (const s of packed) {
    for (const piece of splitLong(s.body.trim(), maxChars, overlap)) {
      out.push({ chunkIndex: out.length, articleRef: s.ref, text: piece });
    }
  }
  return out;
}
