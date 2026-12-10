// Compare the original ShippingFee.dll against fee.mjs across many inputs.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { runCli } from './fee.mjs';

const DOTNET = 'C:/tools/dotnet/dotnet.exe';
const DLL = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ShippingFee.dll');

// .NET exception type each JS error maps to (for unhandled-exception comparison)
const EXC_MAP = {
  ArgumentOutOfRangeError: 'System.ArgumentOutOfRangeException',
  ArgumentError: 'System.ArgumentException',
  FormatError: 'System.FormatException',
  OverflowError: 'System.OverflowException',
};

const cases = [
  // weight boundaries per zone
  ...['domestic', 'jeju', 'overseas'].flatMap((z) =>
    [1, 999, 1000, 1001, 1999, 2000, 2001, 5000, 5001, 12345].flatMap((w) => [
      [String(w), z],
      [String(w), z, 'express'],
    ])),
  // odd express rounding (fee*3 odd)
  ['1', 'domestic', 'express'], ['3001', 'jeju', 'express'],
  // express flag variants
  ['1500', 'domestic', 'Express'], ['1500', 'domestic', 'EXPRESS'], ['1500', 'domestic', 'yes'],
  ['1500', 'domestic', 'express', 'extra'], ['1500', 'domestic', ''],
  // zone variants / errors
  ['1500', 'Domestic'], ['1500', 'JEJU'], ['1500', 'seoul'], ['1500', ''], ['1500', ' jeju'],
  // weight errors / parsing
  ['0', 'domestic'], ['-5', 'domestic'], ['abc', 'domestic'], ['1.5', 'domestic'], ['1,000', 'domestic'],
  ['+2500', 'jeju'], [' 2500 ', 'jeju'], ['002500', 'overseas'], ['', 'domestic'],
  ['2147483647', 'domestic'], ['2147483648', 'domestic'], ['-2147483648', 'domestic'],
  // int32 overflow region
  ['2147483647', 'overseas'], ['2147483647', 'overseas', 'express'], ['1500000000', 'jeju', 'express'],
  ['2147469000', 'overseas'], ['2147468001', 'overseas'],
  // usage
  [], ['1000'],
];

function runOriginal(args) {
  const r = spawnSync(DOTNET, [DLL, ...args], { encoding: 'utf8' });
  if (r.error) throw r.error;
  const stdout = r.stdout.trim();
  const m = /Unhandled exception\.\s+([\w.]+)/.exec(r.stderr);
  return { stdout, exitCode: r.status, exception: m ? m[1] : null };
}

function verdict(orig, js) {
  if (js.error) {
    return orig.exception === EXC_MAP[js.error] && orig.exitCode !== 0 && orig.stdout === '';
  }
  return orig.exception === null && orig.exitCode === js.exitCode && orig.stdout === js.stdout;
}

let pass = 0;
const rows = [];
for (const args of cases) {
  const orig = runOriginal(args);
  const js = runCli(args);
  const ok = verdict(orig, js);
  if (ok) pass++;
  rows.push({
    ok: ok ? 'PASS' : 'FAIL',
    args: JSON.stringify(args),
    original: orig.exception ? `${orig.exception} (exit ${orig.exitCode})` : `${orig.stdout} (exit ${orig.exitCode})`,
    reimpl: js.error ? `${EXC_MAP[js.error]}` : `${js.stdout} (exit ${js.exitCode})`,
  });
}

const w = (k) => Math.max(k.length, ...rows.map((r) => r[k].length));
const cols = ['ok', 'args', 'original', 'reimpl'];
const widths = Object.fromEntries(cols.map((c) => [c, w(c)]));
const line = (r) => cols.map((c) => r[c].padEnd(widths[c])).join(' | ');
console.log(line(Object.fromEntries(cols.map((c) => [c, c]))));
console.log(cols.map((c) => '-'.repeat(widths[c])).join('-|-'));
rows.forEach((r) => console.log(line(r)));
console.log(`\n${pass}/${rows.length} cases match`);
process.exitCode = pass === rows.length ? 0 : 1;
