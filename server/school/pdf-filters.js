/* School (deelmodule): de inpakvormen van een pdf die Node niet zelf kent. Hoort
   bij ./pdf-objecten.js. */
'use strict';
const MAX_STROOM = 12 * 1024 * 1024;

function lzw(buf, vroeg) {
  const uit = []; let tabel, breed, vorig, bits = 0, n = 0, totaal = 0;
  const leeg = () => { tabel = Array.from({ length: 256 }, (_, i) => Buffer.from([i])); tabel.push(null, null); breed = 9; vorig = null; };
  leeg();
  for (const b of buf) {
    bits = ((bits << 8) | b) & 0xFFFFFF; n += 8;
    if (n < breed) continue;
    n -= breed; const code = (bits >> n) & ((1 << breed) - 1);
    if (code === 256) { leeg(); continue; }
    if (code === 257) break;
    const x = tabel[code] || (vorig && Buffer.concat([vorig, vorig.subarray(0, 1)]));
    if (!x || (totaal += x.length) > MAX_STROOM) break;
    uit.push(x);
    if (vorig && tabel.length < 4096) tabel.push(Buffer.concat([vorig, x.subarray(0, 1)]));
    vorig = x;
    breed = tabel.length + vroeg >= 2048 ? 12 : tabel.length + vroeg >= 1024 ? 11 : tabel.length + vroeg >= 512 ? 10 : 9;
  }
  return Buffer.concat(uit);
}
function a85(s) {
  const uit = []; let rij = [];
  const schrijf = (r) => { let v = 0; for (let i = 0; i < 5; i++) v = v * 85 + (i < r.length ? r[i] : 84); for (let i = 0; i < Math.min(4, r.length - 1); i++) uit.push(Math.floor(v / 2 ** (24 - 8 * i)) & 255); };
  for (const c of s) {
    if (c === '~') break;
    if (c === 'z' && !rij.length) { uit.push(0, 0, 0, 0); continue; }
    if (c < '!' || c > 'u') continue;
    rij.push(c.charCodeAt(0) - 33); if (rij.length === 5) { schrijf(rij); rij = []; }
  }
  if (rij.length > 1) schrijf(rij);
  return Buffer.from(uit);
}
// de "voorspeller": elke rij is opgeslagen als verschil met de vorige
function voorspel(b, d) {
  const soort = d.get('Predictor') || 1;
  if (soort < 10) return b;
  const bpp = Math.max(1, Math.ceil((d.get('Colors') || 1) * (d.get('BitsPerComponent') || 8) / 8)), rij = Math.ceil((d.get('Columns') || 1) * (d.get('Colors') || 1) * (d.get('BitsPerComponent') || 8) / 8);
  const n = Math.floor(b.length / (rij + 1)), uit = Buffer.alloc(n * rij);
  for (let r = 0; r < n; r++) {
    const f = b[r * (rij + 1)];
    for (let i = 0; i < rij; i++) {
      const p = r * rij + i, l = i >= bpp ? uit[p - bpp] : 0, o = r ? uit[p - rij] : 0, lo = r && i >= bpp ? uit[p - rij - bpp] : 0;
      let v = 0;
      if (f === 1) v = l; else if (f === 2) v = o; else if (f === 3) v = (l + o) >> 1;
      else if (f === 4) { const q = l + o - lo, a = Math.abs(q - l), c = Math.abs(q - o), e = Math.abs(q - lo); v = a <= c && a <= e ? l : c <= e ? o : lo; }
      uit[p] = b[r * (rij + 1) + 1 + i] + v;
    }
  }
  return uit;
}

module.exports = { lzw, a85, voorspel, MAX_STROOM };
