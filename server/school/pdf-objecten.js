/* School (deelmodule): de binnenkant van een pdf openen -- objecten, stromen en
   pagina's. Hoort bij ./invoer-pdf.js.

   HET BESTAND KOMT VAN BUITEN. Er wordt niets uitgevoerd en niets opgehaald:
   scripts, bijlagen en links in de pdf worden niet eens gelezen. De lezer kijkt
   niet naar de inhoudsopgave van het bestand (die is bij veel pdf's kapot) maar
   loopt de objecten zelf langs. Op uitgepakte bytes, aantallen en diepte zit een
   grens, zodat een klein bestand de server niet lang bezig houdt. */
'use strict';
const zlib = require('node:zlib');
const { fout } = require('./invoer-xml');
const { lzw, a85, voorspel, MAX_STROOM } = require('./pdf-filters');

const MAX_UITGEPAKT = 48 * 1024 * 1024, MAX_OBJECTEN = 200000, MAX_DIEP = 40, MAX_PAGINAS = 300;

class Naam { constructor(n) { this.n = n; } }
class Ref { constructor(n) { this.n = n; } }
class Tekst { constructor(s) { this.s = s; } } // de rauwe bytes, een teken per byte
class Woord { constructor(w) { this.w = w; } } // een opdracht in een pagina, of true/false/null
const EINDE = new Woord('');

const WIT = /[\0\t\n\f\r ]/, GRENS = /[\0\t\n\f\r ()<>[\]{}/%]/;
const ONTSNAP = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };

/* Leest waarden uit `s` (latin1). `ref` staat uit in de opdrachten van een
   pagina: daar bestaan geen verwijzingen. */
class Lezer {
  constructor(s, p = 0, ref = true) { this.s = s; this.p = p; this.ref = ref; }
  wit() {
    const s = this.s;
    for (;;) {
      while (this.p < s.length && WIT.test(s[this.p])) this.p++;
      if (s[this.p] !== '%') return;
      while (this.p < s.length && s[this.p] !== '\n' && s[this.p] !== '\r') this.p++;
    }
  }
  stuk() { const a = this.p; while (this.p < this.s.length && !GRENS.test(this.s[this.p])) this.p++; return this.s.slice(a, this.p); }
  waarde(diep = 0) {
    this.wit();
    const s = this.s, c = s[this.p];
    if (c === undefined) return EINDE;
    if (diep > MAX_DIEP) throw fout('Deze pdf is te ingewikkeld om in te lezen.');
    if (c === '/') { this.p++; return new Naam(this.stuk().replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))); }
    if (c === '(') return this.tekst();
    if (c === '[') {
      this.p++; const uit = [];
      for (;;) { const v = this.waarde(diep + 1); if (v === EINDE || (v instanceof Woord && v.w === ']')) return uit; uit.push(v); }
    }
    if (c === '<') {
      if (s[this.p + 1] !== '<') {
        const b = s.indexOf('>', this.p), hex = s.slice(this.p + 1, b < 0 ? s.length : b).replace(/[^0-9a-f]/gi, '');
        this.p = b < 0 ? s.length : b + 1;
        return new Tekst(Buffer.from(hex.length % 2 ? hex + '0' : hex, 'hex').toString('latin1'));
      }
      this.p += 2; const d = new Map();
      for (;;) {
        const k = this.waarde(diep + 1);
        if (k === EINDE || (k instanceof Woord && k.w === '>>')) return d;
        if (!(k instanceof Naam)) continue;
        const v = this.waarde(diep + 1);
        if (v === EINDE || (v instanceof Woord && v.w === '>>')) return d;
        d.set(k.n, v);
      }
    }
    if (c === '>' && s[this.p + 1] === '>') { this.p += 2; return new Woord('>>'); }
    if (c === ']' || c === '>' || c === ')' || c === '{' || c === '}') { this.p++; return new Woord(c); }
    const w = this.stuk();
    if (/^[+-]*[\d.]/.test(w)) {
      if (this.ref && /^\d+$/.test(w)) { const m = /^[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+R(?![A-Za-z])/.exec(s.slice(this.p, this.p + 24)); if (m) { this.p += m[0].length; return new Ref(Number(w)); } }
      return parseFloat(w.replace(/^[+-]*(?=[+-])/, '')) || 0;
    }
    return w === 'true' ? true : w === 'false' ? false : w === 'null' ? null : new Woord(w);
  }
  tekst() {
    const s = this.s; let uit = '', open = 1;
    for (this.p++; this.p < s.length; this.p++) {
      const c = s[this.p];
      if (c === '\\') {
        const n = s[++this.p], o = /^[0-7]{1,3}/.exec(s.slice(this.p, this.p + 3));
        if (o) { uit += String.fromCharCode(parseInt(o[0], 8) & 255); this.p += o[0].length - 1; }
        else if (n === '\r') { if (s[this.p + 1] === '\n') this.p++; } else if (n !== '\n' && n !== undefined) uit += ONTSNAP[n] || n;
        continue;
      }
      if (c === '(') open++; else if (c === ')' && --open === 0) { this.p++; return new Tekst(uit); }
      uit += c;
    }
    return new Tekst(uit);
  }
}

function open(buf) {
  const s = buf.toString('latin1');
  if (!/%PDF-/.test(s.slice(0, 1024))) throw fout('Dit is geen leesbare pdf.');
  const obj = new Map(), koppen = [];
  let uitgepakt = 0;
  const haal = (v) => { for (let i = 0; v instanceof Ref && i < 20; i++) v = obj.get(v.n); return v instanceof Ref || v === undefined ? null : v; };
  const veld = (d, naam) => { d = haal(d); d = d && d.dict ? d.dict : d; return d instanceof Map ? haal(d.get(naam)) : null; };

  /* De inhoud van een stroom, of null als het een beeld is of een vorm die wij
     niet lezen. */
  function inhoud(st) {
    st = haal(st);
    if (!st || !st.dict) return null;
    let b = buf.subarray(st.van, st.tot);
    const lijst = (x) => { x = haal(x); return Array.isArray(x) ? x.map(haal) : x ? [x] : []; };
    const filters = lijst(st.dict.get('Filter')), parms = lijst(st.dict.get('DecodeParms') || st.dict.get('DP'));
    for (let i = 0; i < filters.length; i++) {
      const f = filters[i] instanceof Naam ? filters[i].n : '', d = parms[i] instanceof Map ? parms[i] : new Map();
      if (f === 'FlateDecode' || f === 'Fl') {
        const opt = { maxOutputLength: MAX_STROOM, finishFlush: zlib.constants.Z_SYNC_FLUSH };
        try { b = zlib.inflateSync(b, opt); }
        catch (e) { if (e.code === 'ERR_BUFFER_TOO_LARGE') throw fout('Deze pdf is uitgepakt te groot om in te lezen.'); try { b = zlib.inflateRawSync(b.subarray(2), opt); } catch (e2) { return null; } }
        b = voorspel(b, d);
      } else if (f === 'LZWDecode' || f === 'LZW') b = voorspel(lzw(b, d.get('EarlyChange') === 0 ? 0 : 1), d);
      else if (f === 'ASCII85Decode' || f === 'A85') b = a85(b.toString('latin1').replace(/^\s*<~/, ''));
      else if (f === 'ASCIIHexDecode' || f === 'AHx') b = Buffer.from(b.toString('latin1').split('>')[0].replace(/[^0-9a-f]/gi, ''), 'hex');
      else return null;
      if ((uitgepakt += b.length) > MAX_UITGEPAKT) throw fout('Deze pdf is uitgepakt te groot om in te lezen.');
    }
    return b;
  }

  const zoek = /(?:(\d{1,10})[\0\t\n\f\r ]+\d{1,5}[\0\t\n\f\r ]+obj|\btrailer)(?![A-Za-z])/g;
  let m;
  while ((m = zoek.exec(s))) {
    if (obj.size > MAX_OBJECTEN) throw fout('Deze pdf is te ingewikkeld om in te lezen.');
    const l = new Lezer(s, zoek.lastIndex);
    let v = l.waarde();
    if (!m[1]) { if (v instanceof Map) koppen.push(v); continue; }
    if (v instanceof Map) {
      l.wit();
      if (s.startsWith('stream', l.p)) {
        let van = l.p + 6; if (s[van] === '\r') van++; if (s[van] === '\n') van++;
        const lang = v.get('Length');
        let tot = typeof lang === 'number' && /^\s{0,4}endstream/.test(s.slice(van + lang, van + lang + 14)) ? van + lang : s.indexOf('endstream', van);
        if (tot < 0) tot = s.length;
        v = { dict: v, van, tot }; l.p = tot;
      }
    }
    obj.set(Number(m[1]), v);
    zoek.lastIndex = Math.max(zoek.lastIndex, Math.min(l.p, s.length));
  }
  const soort = (d) => { const t = veld(d, 'Type'); return t instanceof Naam ? t.n : ''; };
  for (const v of [...obj.values()]) if (v && v.dict && soort(v) === 'XRef') koppen.push(v.dict);
  if (koppen.some(k => k.get('Encrypt'))) throw fout('Deze pdf is beveiligd. Vraag de maker om een versie zonder beveiliging.');
  // nieuwere pdf's bewaren hun objecten samen, ingepakt in een stroom
  for (const v of [...obj.values()]) if (v && v.dict && soort(v) === 'ObjStm') {
    const b = inhoud(v); if (!b) continue;
    const t = b.toString('latin1'), kop = new Lezer(t), eerste = veld(v, 'First') || 0, n = Math.min(veld(v, 'N') || 0, 20000);
    const rij = [];
    for (let i = 0; i < n; i++) { const a = kop.waarde(), c = kop.waarde(); if (typeof a !== 'number' || typeof c !== 'number') break; rij.push([a, c]); }
    for (const [nr, plek] of rij) if (!obj.has(nr)) obj.set(nr, new Lezer(t, eerste + plek).waarde());
  }

  let top = null;
  for (const k of koppen) { const r = haal(k.get('Root')); if (r instanceof Map && r.get('Pages')) top = r; }
  if (!top) for (const v of obj.values()) if (v instanceof Map && soort(v) === 'Catalog') top = v;
  const paginas = [], gezien = new Set();
  (function loop(ref, erf, diep) {
    const d = haal(ref);
    if (!(d instanceof Map) || gezien.has(d) || diep > MAX_DIEP) return;
    gezien.add(d);
    const hier = Object.assign({}, erf);
    for (const k of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) if (d.get(k) !== undefined) hier[k] = haal(d.get(k));
    const kids = haal(d.get('Kids'));
    if (Array.isArray(kids)) for (const x of kids) loop(x, hier, diep + 1);
    else if (paginas.push(Object.assign(hier, { d })) > MAX_PAGINAS) throw fout('Deze pdf heeft meer dan ' + MAX_PAGINAS + ' pagina\'s. Voer hem in delen in.');
  })(top && top.get('Pages'), {}, 0);
  if (!paginas.length) throw fout('In deze pdf staan geen leesbare pagina\'s.');
  return { paginas, haal, veld, inhoud };
}

module.exports = { open, Lezer, Naam, Ref, Tekst, Woord, EINDE };
