// Memo Stats 통계 기능 재구현 (REQUIREMENTS.md 기준)

const WORDS_PER_MINUTE = 200; // R4.3
const MAX_TAGS = 3; // R4.4-5
const LINE_BREAK = /\r?\n/; // R4.1-1: LF 또는 CRLF
const WHITESPACE_RUN = /\s+/; // R4.2-1
const TAG_PATTERN = /#([\p{L}\p{N}_]+)/gu; // R4.4-1

/** R4.1: trim() 후 비어 있지 않은 줄의 수 */
export function countLines(text) {
  let count = 0;
  for (const line of text.split(LINE_BREAK)) {
    if (line.trim().length > 0) count += 1;
  }
  return count;
}

/** R4.2: 공백 문자 연속으로 나눈 비어 있지 않은 조각의 수 */
export function countWords(text) {
  let count = 0;
  for (const piece of text.split(WHITESPACE_RUN)) {
    if (piece.length > 0) count += 1;
  }
  return count;
}

/** R4.3 */
export function readingMinutes(words) {
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

/** UTF-16 코드 유닛 순 비교 (R4.4-4, localeCompare 아님) */
function compareCodeUnits(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** R4.4: 상위 태그 최대 3개 */
export function topTags(text) {
  const counts = new Map();
  for (const match of text.matchAll(TAG_PATTERN)) {
    const tag = match[1].toLowerCase();
    counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  const list = Array.from(counts, ([tag, count]) => ({ tag, count }));
  list.sort((x, y) => y.count - x.count || compareCodeUnits(x.tag, y.tag));
  return list.slice(0, MAX_TAGS);
}

/** R3/R4: 문자열 텍스트 → 통계 객체 */
export function summarize(text) {
  const words = countWords(text);
  return {
    lines: countLines(text),
    words,
    readingMinutes: readingMinutes(words),
    tags: topTags(text),
  };
}

/** R2.2: IPC 처리기 수준 입력 강제 변환까지 포함한 진입점 */
export function summarizeIpcArg(arg) {
  return summarize(String(arg ?? ''));
}

export const CHANNEL = 'memo:summarize'; // R1.1
