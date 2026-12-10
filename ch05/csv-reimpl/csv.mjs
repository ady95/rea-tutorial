// Independent implementation written from SPEC.md (rules referenced inline).

const HEADER = "id,title"; // O1
const EOL = "\n"; // O6

// O4/O5: always quote; double embedded quotes; leave everything else as-is.
function quoteField(value) {
  const text = String(value);
  let out = '"';
  for (const ch of text) out += ch === '"' ? '""' : ch;
  return out + '"';
}

export function toCsv(notes) {
  if (typeof notes?.map !== "function") {
    // I2: non-arrays fail like the original (no `.map`).
    throw new TypeError("notes.map is not a function");
  }
  let out = HEADER + EOL;
  for (let i = 0; i < notes.length; i++) {
    if (!(i in notes)) {
      out += EOL; // E2: hole -> empty line
      continue;
    }
    const note = notes[i]; // I3: null/undefined throws on property access
    out += `${note.id}` + "," + quoteField(note.title) + EOL; // O2, O3, E1
  }
  return out; // O7: every line, including the last, ends with EOL
}
