// 원본 tagcode.exe 와 재구현 tagcode_re.exe 의 출력/종료 코드 비교
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const ORIG = path.join(dir, 'tagcode.exe');
const RE = path.join(dir, 'tagcode_re.exe');

// 각 케이스는 인자 배열 (null = 인자 없음)
const cases = [
  null,
  [''],
  ['a'], ['A'], ['abc'], ['hello'], ['Hello, World!'], ['tagcode'],
  ['0'], ['1234'], ['9999'], ['        '], ['~!@#$%^&*()_+'],
  ['The quick brown fox jumps over the lazy dog'],
  ['x'.repeat(1000)], ['ab'.repeat(257)],
  ['first', 'second'],          // 추가 인자는 무시되는지
  ['quote"inside'], ['back\\slash'], ['tab\there'],
];
// 결정적 의사난수 ASCII 입력 추가 (출력 가능 문자 0x20~0x7e)
let seed = 12345;
const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32;
for (let i = 0; i < 300; i++) {
  const len = 1 + Math.floor(rnd() * 40);
  let s = '';
  for (let j = 0; j < len; j++) s += String.fromCharCode(0x20 + Math.floor(rnd() * 95));
  cases.push([s]);
}

const run = (exe, args) => {
  const r = spawnSync(exe, args ?? [], { encoding: 'latin1', windowsHide: true });
  if (r.error) throw r.error;
  return { stdout: r.stdout, stderr: r.stderr, status: r.status };
};

let pass = 0, fail = 0;
const grades = {};
for (const args of cases) {
  const a = run(ORIG, args), b = run(RE, args);
  const ok = a.stdout === b.stdout && a.stderr === b.stderr && a.status === b.status;
  const label = args === null ? '(no args)' : JSON.stringify(args).slice(0, 60);
  const g = (a.stdout.match(/grade=(\w+)/) || [, 'usage'])[1];
  grades[g] = (grades[g] || 0) + 1;
  if (ok) pass++;
  else {
    fail++;
    console.log(`MISMATCH ${label}\n  orig: ${JSON.stringify(a)}\n  re:   ${JSON.stringify(b)}`);
  }
  if (cases.indexOf(args) < 20) console.log(`${ok ? 'OK  ' : 'FAIL'} ${label.padEnd(62)} exit=${a.status} ${a.stdout.trim()}`);
}
console.log(`\n총 ${cases.length}건: 일치 ${pass}, 불일치 ${fail}`);
console.log('원본 출력 등급 분포:', grades);
process.exit(fail ? 1 : 0);
