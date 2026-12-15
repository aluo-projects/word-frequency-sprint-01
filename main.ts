// Top-10 word frequency: byte scan into an open-addressing hash table.
// Words are lowercase a-z runs; everything else is a separator. The table
// stores each distinct word's first occurrence (start, length) in the input
// buffer plus its count, so counting allocates no per-word strings. Hash
// collisions still compare the full word bytes before merging counts.
const { readFileSync, readdirSync, writeFileSync } = require('node:fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir).find((f) => f.endsWith('.in'));
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

// Capacity from input size: distinct words are far fewer than bytes/8 in
// practice, and the table grows if that ever stops being true.
let cap = 1024;
while (cap < n / 8) cap <<= 1;
let mask = cap - 1;
let starts = new Int32Array(cap).fill(-1);
let lens = new Int32Array(cap);
let counts = new Int32Array(cap);
let hashes = new Int32Array(cap);
let used = 0;

function grow() {
  const oldStarts = starts, oldLens = lens, oldCounts = counts, oldHashes = hashes;
  cap <<= 1;
  mask = cap - 1;
  starts = new Int32Array(cap).fill(-1);
  lens = new Int32Array(cap);
  counts = new Int32Array(cap);
  hashes = new Int32Array(cap);
  for (let i = 0; i < oldStarts.length; i++) {
    if (oldStarts[i] === -1) continue;
    const h = oldHashes[i];
    let idx = (h ^ (h >>> 16)) & mask;
    while (starts[idx] !== -1) idx = (idx + 1) & mask;
    starts[idx] = oldStarts[i];
    lens[idx] = oldLens[i];
    counts[idx] = oldCounts[i];
    hashes[idx] = h;
  }
}

let i = 0;
while (i < n) {
  let b = buf[i];
  if (b < 97 || b > 122) { i++; continue; }
  const start = i;
  let h = 2166136261 | 0;
  while (i < n && (b = buf[i]) >= 97 && b <= 122) {
    h = Math.imul(h ^ b, 16777619);
    i++;
  }
  const len = i - start;
  let idx = (h ^ (h >>> 16)) & mask;
  for (;;) {
    const s = starts[idx];
    if (s === -1) {
      starts[idx] = start;
      lens[idx] = len;
      counts[idx] = 1;
      hashes[idx] = h;
      if (++used > cap * 0.7) grow();
      break;
    }
    if (hashes[idx] === h && lens[idx] === len) {
      // Compare backwards: long words here tend to share a long prefix.
      let eq = true;
      for (let j = len - 1; j >= 0; j--) {
        if (buf[s + j] !== buf[start + j]) { eq = false; break; }
      }
      if (eq) { counts[idx]++; break; }
    }
    idx = (idx + 1) & mask;
  }
}

// Keep the best ten: count descending, then word ascending. A word is only
// turned into a string when its count can still reach the top ten.
const best = [];
for (let idx = 0; idx < cap; idx++) {
  if (starts[idx] === -1) continue;
  const c = counts[idx];
  if (best.length === 10 && c < best[9][1]) continue;
  const w = buf.toString('latin1', starts[idx], starts[idx] + lens[idx]);
  if (best.length === 10 && c === best[9][1] && w >= best[9][0]) continue;
  let j = best.length;
  while (j > 0 && (best[j - 1][1] < c || (best[j - 1][1] === c && best[j - 1][0] > w))) j--;
  best.splice(j, 0, [w, c]);
  if (best.length > 10) best.length = 10;
}

const out = best.map(([w, c]) => w + ' ' + c).join('\n');
writeFileSync(outDir + '/' + name.replace(/\.in$/, '.out'), out ? out + '\n' : '');
