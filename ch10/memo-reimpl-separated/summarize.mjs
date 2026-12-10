// Memo Stats — clean-room reimplementation from REQUIREMENTS.md (R2–R5).
// Pure, synchronous, no dependencies (R2.2, R2.3, R5.1).

// R4.1: line separator is LF or CRLF; a lone CR does not split.
const LINE_SPLIT = /\r?\n/;
// R4.2: ECMAScript \s (includes NBSP, U+3000, U+FEFF, Zs; excludes U+200B).
const WORD_SPLIT = /\s+/;
// R4.4: '#' followed by one or more \p{L}, \p{N} or '_' (code-point based, u flag).
const TAG_RE = /#([\p{L}\p{N}_]+)/gu;

export function summarize(input) {
  // R3.1: null/undefined -> "", everything else -> String(value). R3.2: no other validation.
  const text = String(input ?? "");

  // R4.1: count lines whose trim() is non-empty; empty input -> 0.
  let lines = 0;
  for (const line of text.split(LINE_SPLIT)) {
    if (line.trim() !== "") lines++;
  }

  // R4.2: split whole input on \s+, drop empty pieces (leading/trailing whitespace).
  let words = 0;
  for (const piece of text.split(WORD_SPLIT)) {
    if (piece !== "") words++;
  }

  // R4.3: max(1, ceil(words / 200)).
  const readingMinutes = Math.max(1, Math.ceil(words / 200));

  // R4.4 extraction (left-to-right, non-overlapping, no preceding-char condition)
  // + normalization (locale-independent toLowerCase, no NFC) + counting.
  const counts = new Map();
  for (const m of text.matchAll(TAG_RE)) {
    const tag = m[1].toLowerCase();
    counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }

  // R4.4 sort: count desc, then tag asc by UTF-16 code units (< / >, no localeCompare).
  // R4.4 slice: top 3; each element is { tag, count } in that order.
  const tags = [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => {
      if (a.count !== b.count) return b.count - a.count;
      if (a.tag < b.tag) return -1;
      if (a.tag > b.tag) return 1;
      return 0;
    })
    .slice(0, 3);

  // Output: exactly these four properties in this order (section 4, R5.3 plain data).
  return { lines, words, readingMinutes, tags };
}

// R2.1: default export is the same function.
export default summarize;
