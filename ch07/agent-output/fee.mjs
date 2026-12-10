// Re-implementation of ShippingFee.dll based solely on SPEC.md.

const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;

const BASE_FEE = { domestic: 3000, jeju: 6000, overseas: 15000 }; // C2

export class ArgumentOutOfRangeError extends Error {}
export class ArgumentError extends Error {}
export class FormatError extends Error {}
export class OverflowError extends Error {}

// C1–C10. All arithmetic is unchecked int32 (C9).
export function calculateFee(weightGrams, zone, express) {
  if (weightGrams <= 0) throw new ArgumentOutOfRangeError('weightGrams'); // C1
  if (!Object.hasOwn(BASE_FEE, zone)) throw new ArgumentError('unknown zone (Parameter \'zone\')'); // C3, C4
  const base = BASE_FEE[zone];
  const units = Math.max(0, Math.trunc(((weightGrams - 1) | 0) / 1000)); // C5, C6
  let fee = (base + Math.imul(units, 1000)) | 0; // C7
  if (express) fee = Math.trunc(Math.imul(fee, 3) / 2) | 0; // C8
  return fee; // C10
}

// M5: Int32.Parse with NumberStyles.Integer (invariant-like sign symbols).
export function parseInt32(s) {
  const m = /^[\t\n\v\f\r ]*([+-]?)([0-9]+)[\t\n\v\f\r ]*$/.exec(s);
  if (!m) throw new FormatError(`The input string '${s}' was not in a correct format.`);
  const v = BigInt(m[1] + m[2]);
  if (v < BigInt(INT32_MIN) || v > BigInt(INT32_MAX)) {
    throw new OverflowError('Value was either too large or too small for an Int32.');
  }
  return Number(v);
}

// M1–M6: returns { stdout, exitCode, error } mirroring the CLI program.
export function runCli(args) {
  if (args.length < 2) {
    return { stdout: 'usage: ShippingFee <weightGrams> <zone> [express]', exitCode: 1, error: null }; // M1
  }
  try {
    const weight = parseInt32(args[0]); // M2
    const zone = args[1];
    const express = args.length > 2 && args[2] === 'express'; // M3
    return { stdout: `fee=${calculateFee(weight, zone, express)}`, exitCode: 0, error: null }; // M4, M7
  } catch (e) {
    return { stdout: '', exitCode: null, error: e.constructor.name }; // M6: unhandled -> non-zero
  }
}
