// Compare original tagcode against tagcode_re for stdout, stderr and exit code.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const ORIG = path.join(dir, 'tagcode');
const RE = path.join(dir, 'tagcode_re');

// Each case is an argv array (excluding program name).
const cases = [
  [],                         // no args -> usage
  [''],                       // empty string
  ['a'], ['A'], ['z'], ['0'], [' '], ['~'],
  ['hello'], ['Hello, World!'], ['tagcode'], ['PLATINUM'], ['GOLD'],
  ['abc', 'extra'],           // extra args
  ['The quick brown fox jumps over the lazy dog'],
  ['!@#$%^&*()_+-=[]{}|;:\'",.<>/?`~'],
  ['a'.repeat(1000)],
  ['0123456789'.repeat(50)],
];

// Deterministic pseudo-random printable-ASCII strings for wider coverage.
let seed = 12345;
const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32;
for (let i = 0; i < 300; i++) {
  const len = 1 + Math.floor(rnd() * 40);
  let s = '';
  for (let j = 0; j < len; j++) s += String.fromCharCode(32 + Math.floor(rnd() * 95));
  cases.push([s]);
}

const run = (bin, args) => {
  const r = spawnSync(bin, args, { encoding: 'utf8' });
  return { stdout: r.stdout, stderr: r.stderr, status: r.status };
};

let pass = 0, fail = 0;
const grades = {};
for (const args of cases) {
  const a = run(ORIG, args), b = run(RE, args);
  const ok = a.stdout === b.stdout && a.stderr === b.stderr && a.status === b.status;
  const label = JSON.stringify(args).slice(0, 50);
  if (ok) {
    pass++;
    const g = (a.stdout.match(/grade=(\w+)/) || [, 'usage'])[1];
    grades[g] = (grades[g] || 0) + 1;
  } else {
    fail++;
    console.log(`MISMATCH ${label}\n  orig: ${JSON.stringify(a)}\n  re:   ${JSON.stringify(b)}`);
  }
  if (cases.indexOf(args) < 18) {
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${label.padEnd(52)} exit=${a.status} ${a.stdout.trim()}`);
  }
}
console.log(`\n... plus ${cases.length - 18} random ASCII cases`);
console.log('grade coverage:', grades);
console.log(`total=${cases.length} pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
