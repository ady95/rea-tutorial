import { createRequire } from "node:module";
import { toCsv as reimpl } from "./csv.mjs";

const require = createRequire(import.meta.url);
const { toCsv: original } = require("../notes-example/csv.js");

const cases = {
  "빈 배열": [],
  "main.js 기본 입력": [{ id: 1, title: "First note" }],
  "쉼표": [{ id: 2, title: "a, b, c" }],
  "큰따옴표": [{ id: 3, title: 'He said "hi"' }, { id: 4, title: '"' }],
  "줄바꿈(LF/CRLF)": [{ id: 5, title: "line1\nline2" }, { id: 6, title: "x\r\ny" }],
  "한글": [{ id: 7, title: "회의록 정리" }],
  "혼합": [{ id: 8, title: '한글, "따옴표"\n그리고 줄바꿈' }],
  "빈 제목/공백": [{ id: 9, title: "" }, { id: 10, title: "  " }],
  "null·undefined·숫자": [{ id: null, title: undefined }, { title: null }, { id: 0, title: 42 }],
  "id에 쉼표": [{ id: "1,2", title: "t" }],
  "이모지·서로게이트": [{ id: 11, title: "😀 \uD800 끝" }],
  "희소 배열": [{ id: 1, title: "a" }, , { id: 3, title: "c" }],
  "여분 속성 무시": [{ id: 12, title: "t", body: "ignored" }],
};

function run(fn, input) {
  try {
    return { ok: true, bytes: Buffer.from(fn(input), "utf8") };
  } catch (e) {
    return { ok: false, error: `${e.constructor.name}` };
  }
}

const errorCases = { "null 입력": null, "객체 입력": {}, "null 요소": [null] };

let failed = 0;
for (const [name, input] of Object.entries({ ...cases, ...errorCases })) {
  const a = run(original, input);
  const b = run(reimpl, input);
  const same = a.ok && b.ok ? a.bytes.equals(b.bytes) : !a.ok && !b.ok && a.error === b.error;
  if (!same) failed++;
  const detail = a.ok ? `${a.bytes.length}B ${JSON.stringify(a.bytes.toString("utf8"))}` : `throws ${a.error}`;
  console.log(`${same ? "SAME" : "DIFF"}  ${name.padEnd(16)} ${detail}`);
  if (!same) console.log(`      reimpl: ${b.ok ? JSON.stringify(b.bytes.toString("utf8")) : "throws " + b.error}`);
}
console.log(`\n${Object.keys(cases).length + Object.keys(errorCases).length}개 중 불일치 ${failed}개`);
process.exitCode = failed ? 1 : 0;
