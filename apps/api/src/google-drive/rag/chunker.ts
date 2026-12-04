/** A passage of a file's text; offsets are character positions in that text. */
export interface Chunk {
  content: string;
  startOffset: number;
  endOffset: number;
}

export interface ChunkOptions {
  /** Longest passage, in characters. */
  size: number;
  /** About how many characters each passage repeats from the one before. */
  overlap: number;
}

export const DEFAULT_CHUNKING: ChunkOptions = { size: 500, overlap: 50 };

/** Tried in order: paragraphs, lines, sentences, words, then a hard cut. */
const SEPARATORS = ['\n\n', '\n', '. ', ' '];

type Range = readonly [start: number, end: number];

/**
 * Recursive character splitting (the LangChain approach, ~500 characters
 * with ~50 of overlap) done on positions, so every passage knows exactly
 * where it sits in the text: split at the coarsest separator that occurs,
 * re-split any piece still too long with the next one, then pack pieces
 * into passages, starting each new passage with the tail pieces of the last
 * that fit in the overlap. Whitespace-only passages are dropped.
 */
export function chunkText(text: string, opts: ChunkOptions = DEFAULT_CHUNKING): Chunk[] {
  if (opts.size < 1 || opts.overlap < 0 || opts.overlap >= opts.size) {
    throw new Error('chunkText: need size ≥ 1 and 0 ≤ overlap < size');
  }
  const pieces = split(text, [0, text.length], 0, opts.size);
  return pack(pieces, opts)
    .map(([start, end]) => trimmed(text, start, end))
    .filter((c): c is Chunk => c !== null);
}

/** Contiguous ranges covering [start, end), each at most `size` long. */
function split(text: string, [start, end]: Range, level: number, size: number): Range[] {
  if (end - start <= size) return [[start, end]];
  const sep = SEPARATORS.at(level);
  if (sep === undefined) {
    const out: Range[] = [];
    for (let i = start; i < end; i += size) out.push([i, Math.min(i + size, end)]);
    return out;
  }
  const parts: Range[] = [];
  let from = start;
  for (let i = text.indexOf(sep, start); i !== -1 && i < end; i = text.indexOf(sep, i + 1)) {
    const cut = Math.min(i + sep.length, end); // the separator stays with the text before it
    if (cut > from) parts.push([from, cut]);
    from = cut;
  }
  if (from < end) parts.push([from, end]);
  if (parts.length === 1) return split(text, [start, end], level + 1, size);
  return parts.flatMap((p) => (p[1] - p[0] > size ? split(text, p, level + 1, size) : [p]));
}

/** Packs consecutive pieces into passages of at most `size`, with overlap. */
function pack(pieces: Range[], { size, overlap }: ChunkOptions): Range[] {
  const out: Range[] = [];
  let window: Range[] = [];
  const length = (w: Range[]) => {
    const first = w.at(0);
    const last = w.at(-1);
    return first && last ? last[1] - first[0] : 0;
  };
  for (const piece of pieces) {
    const first = window.at(0);
    if (first && piece[1] - first[0] > size) {
      out.push([first[0], window.at(-1)?.[1] ?? first[1]]);
      // Carry the tail of this passage into the next, as long as it fits
      // in the overlap and leaves room for the new piece.
      const carry: Range[] = [];
      for (let i = window.length - 1; i > 0; i--) {
        const w = window.at(i);
        if (!w) break;
        const next = [w, ...carry];
        if (length(next) > overlap || piece[1] - w[0] > size) break;
        carry.unshift(w);
      }
      window = carry;
    }
    window.push(piece);
  }
  const first = window.at(0);
  if (first) out.push([first[0], window.at(-1)?.[1] ?? first[1]]);
  return out;
}

function trimmed(text: string, start: number, end: number): Chunk | null {
  let s = start;
  let e = end;
  while (s < e && /\s/.test(text.charAt(s))) s++;
  while (e > s && /\s/.test(text.charAt(e - 1))) e--;
  return e > s ? { content: text.slice(s, e), startOffset: s, endOffset: e } : null;
}
