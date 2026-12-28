/* School (deelmodule): van losse stukjes tekst naar regels, kolommen, koppen en
   alinea's. Hoort bij ./invoer-pdf.js.

   Een pdf kent geen alinea's; alleen plekken op een blad. Alles hier is dus
   AFGELEID uit wit, lettergrootte en herhaling. De docent leest het voorstel na
   voordat er iets in de klas komt; dat zegt het scherm er ook bij. */
'use strict';
const { fout } = require('./invoer-xml');
const { ONBEKEND } = require('./pdf-letters');

const MAX_REGELS = 1500; // op een blad

const midden = (rij) => { const s = rij.slice().sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const LIGA = { '\uFB00': 'ff', '\uFB01': 'fi', '\uFB02': 'fl', '\uFB03': 'ffi', '\uFB04': 'ffl', '\u00AD': '-' };

/* Stukjes op dezelfde hoogte vormen een regel. Een kleiner, hoger teken er
   vlak achter is een macht; zonder merkteken zou 10² als 102 in de les staan. */
function regels(stukjes) {
  const uit = [];
  // eerst de grote letters: een macht zoekt daarna de regel waar hij aan vastzit
  const trede = (s) => Math.round(s.maat * 2);
  for (const s of stukjes.slice().sort((a, b) => trede(b) - trede(a) || a.y - b.y || a.x - b.x)) {
    let r = null, dichtst = Infinity;
    for (const q of uit) {
      const d = Math.abs(q.y - s.y), klein = s.maat < 0.9 * q.maat;
      if (d > 0.65 * q.maat || d >= dichtst) continue;
      // wat over andere letters heen ligt, is een eigen regel
      if (klein && q.st.some(z => Math.min(z.x + z.b, s.x + s.b) - Math.max(z.x, s.x) > 0.5 * Math.min(z.b, s.b))) continue;
      if (d < 0.25 * Math.min(q.maat, s.maat) || (klein && q.st.some(z => s.x - z.x - z.b > -0.3 * q.maat && s.x - z.x - z.b < 0.4 * q.maat))) { r = q; dichtst = d; }
    }
    if (!r && uit.length > MAX_REGELS) throw fout('Deze pdf is te ingewikkeld om in te lezen.');
    if (!r) { r = { y: s.y, maat: s.maat, st: [], x0: s.x, x1: s.x + s.b }; uit.push(r); }
    r.st.push(s); r.x0 = Math.min(r.x0, s.x); r.x1 = Math.max(r.x1, s.x + s.b);
  }
  return uit.sort((a, b) => a.y - b.y).map(regel).filter(r => r.t);
}
function regel(r) {
  const st = r.st.sort((a, b) => a.x - b.x);
  let t = '', eind = null, stand = 0, vet = 0, tekens = 0, vorig = null;
  for (const s of st) {
    // vet wordt soms gemaakt door dezelfde letters twee keer neer te zetten
    if (vorig && vorig.t === s.t && Math.abs(vorig.x - s.x) < 0.2 * s.maat && Math.abs(vorig.y - s.y) < 0.2 * s.maat) continue;
    const gat = eind === null ? 0 : s.x - eind, klein = s.maat < 0.9 * r.maat, d = r.y - s.y;
    const hier = klein && d > 0.18 * r.maat ? 1 : klein && d < -0.08 * r.maat ? -1 : 0;
    if (eind !== null) t += gat > 1.8 * r.maat ? ' | ' : gat > 0.13 * Math.min(s.maat, vorig.maat) ? ' ' : '';
    if (hier && hier !== stand && t && !/\s$/.test(t)) t += hier > 0 ? '^' : '_';
    t += s.t; stand = hier; eind = Math.max(eind === null ? -Infinity : eind, s.x + s.b); vorig = s;
    tekens += s.t.length; if (s.vet) vet += s.t.length;
  }
  t = t.replace(/[\uFB00-\uFB04\u00AD]/g, c => LIGA[c]).replace(/[\0-\x1F\x7F]/g, '').replace(/\s+/g, ' ').trim();
  return { t: t.replace(/^[\u2022\u25CF\u25AA\u25A0\u25E6\u2023\uF0B7\uF0A7](?: ?\| ?| )?/, '• ').replace(/^• ?$/, ''), y: r.y, x0: r.x0, x1: r.x1, maat: r.maat, vet: tekens > 0 && vet >= 0.9 * tekens, tabel: t.includes(' | ') };
}

/* Zoek een witte baan van boven naar beneden met aan beide kanten echte
   regels. Korte vakjes zijn een tabel en geen kolom. */
function baan(st, maat) {
  const op = st.slice().sort((a, b) => a.x - b.x);
  let eind = -Infinity, beste = null;
  op.forEach((s, i) => {
    if (i && s.x - eind > 1.1 * maat && (!beste || s.x - eind > beste.wit)) beste = { i, wit: s.x - eind };
    eind = Math.max(eind, s.x + s.b);
  });
  if (!beste) return null;
  const kanten = [op.slice(0, beste.i), op.slice(beste.i)];
  return kanten.every(k => { const r = regels(k); return r.length >= 4 && midden(r.map(x => x.t.length)) >= 16; }) ? kanten : null;
}
function volgorde(st, maat, diep = 0) {
  if (st.length < 12 || diep > 6) return [regels(st)];
  const direct = baan(st, maat);
  if (direct) return direct.flatMap(k => volgorde(k, maat, diep + 1));
  /* Een kop of een voet over de volle breedte verbergt de kolommen. Haal er van
     boven, en anders van onder, regels af tot de baan zichtbaar wordt. */
  const hoogtes = [...new Set(st.map(s => Math.round(s.y)))].sort((a, b) => a - b), stap = Math.max(1, Math.ceil(hoogtes.length / 40));
  for (let i = stap; i < hoogtes.length - 4; i += stap) {
    const onder = st.filter(s => Math.round(s.y) >= hoogtes[i]), k = baan(onder, maat);
    if (k) return [regels(st.filter(s => Math.round(s.y) < hoogtes[i])), ...k.flatMap(x => volgorde(x, maat, diep + 1))];
  }
  for (let i = hoogtes.length - stap; i > 4; i -= stap) {
    const boven = st.filter(s => Math.round(s.y) < hoogtes[i]), k = baan(boven, maat);
    if (k) return [...k.flatMap(x => volgorde(x, maat, diep + 1)), ...volgorde(st.filter(s => Math.round(s.y) >= hoogtes[i]), maat, diep + 1)];
  }
  return [regels(st)];
}

/* Kop- en voetregels: wat op veel bladen op dezelfde plek staat, op het
   paginanummer na. */
function zonderRand(bladen) {
  const vorm = (r) => r.t.replace(/\d+/g, '#').toLowerCase(), aan = (b, r) => r.y < 0.1 * b.hoog || r.y > 0.9 * b.hoog;
  const tel = new Map(); let weg = 0;
  for (const b of bladen) for (const v of new Set(b.blokken.flat().filter(r => aan(b, r)).map(vorm))) tel.set(v, (tel.get(v) || 0) + 1);
  const grens = Math.max(3, bladen.length * 0.3);
  for (const b of bladen) b.blokken = b.blokken.map(k => k.filter(r => {
    const rand = aan(b, r) && (tel.get(vorm(r)) >= grens || /^(?:pagina |blz\.? |- ?)?\d{1,4}(?: ?-| van \d+| ?\/ ?\d+)?$/i.test(r.t));
    if (rand) weg++; return !rand;
  }));
  return weg;
}

/* Bladen -> regels zoals de Word-lezer ze geeft: { kop, t }. */
function alineas(bladen) {
  const alles = bladen.flatMap(b => b.blokken.flat()), per = new Map();
  for (const r of alles) { const m = Math.round(r.maat * 2) / 2; per.set(m, (per.get(m) || 0) + r.t.length); }
  const gewoon = [...per].sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || 10;
  // elke duidelijk grotere maat is een niveau; vet op gewone maat is het laagste
  const maten = [];
  for (const m of [...per.keys()].filter(m => m >= gewoon * 1.12).sort((a, b) => b - a)) if (!maten.length || maten[maten.length - 1] - m > 0.6) maten.push(m);
  const kopVan = (r) => {
    if (r.t.length > 140 || r.tabel || !/\p{L}/u.test(r.t)) return 0;
    const i = maten.findIndex(m => r.maat >= m - 0.6);
    if (i >= 0) return i + 1;
    return r.vet && r.t.length <= 90 && !/[.,;:]$/.test(r.t) && r.maat >= gewoon * 0.95 ? maten.length + 1 : 0;
  };
  // "ict-les" midden in een regel bewijst dat het streepje aan een regeleinde erbij hoort
  const streep = new Set(alles.flatMap(r => r.t.toLowerCase().match(/\p{L}+-\p{L}+/gu) || []));
  const uit = []; let vorige = null;
  for (const b of bladen) for (const blok of b.blokken) {
    const rand = midden(blok.map(r => r.x1).sort((a, c) => c - a).slice(0, Math.ceil(blok.length / 3)));
    const wit = midden(blok.slice(1).map((r, i) => r.y - blok[i].y).filter(d => d > 0));
    let in_blok = false;
    for (const r of blok) {
      const kop = kopVan(r), v = vorige;
      // de regel was vol als het volgende woord er niet meer bij paste
      const vol = v && (/\p{L}-$/u.test(v.uit.t) || v.r.x1 + (r.t.split(' ')[0].length + 1) * 0.48 * r.maat > rand - 0.02 * (rand - v.r.x0));
      const dicht = in_blok && v && r.y - v.r.y < (kop ? 1.5 * r.maat : 1.35 * wit) + 0.5 && r.y >= v.r.y;
      const over = !in_blok && v && !/[.!?:;]$/.test(v.uit.t) && /^\p{Ll}/u.test(r.t) && !v.r.tabel; // een zin die op het volgende blad doorgaat
      const samen = v && !r.tabel && !v.r.tabel && !/^(?:•|[-\u2013] |\d{1,2}[.)] |[a-z][.)] )/.test(r.t) &&
        (kop ? kop === v.uit.kop && dicht : !v.uit.kop && ((dicht && vol) || over));
      if (samen) {
        const paar = /(\p{L}+-)$/u.exec(v.uit.t), rest = /^\p{L}+/u.exec(r.t);
        const hoort = paar && rest && streep.has((paar[1] + rest[0]).toLowerCase());
        const breek = /(\p{L})-$/u.test(v.uit.t) && /^\p{Ll}/u.test(r.t);
        // "taal- en rekenles" houdt zijn streepje, "voor-beeld" niet
        v.uit.t = hoort ? v.uit.t + r.t : breek && !/^(?:en|of|noch|dan|als|tot|t\/m)\b/.test(r.t) ? v.uit.t.slice(0, -1) + r.t : v.uit.t + ' ' + r.t;
        v.r = Object.assign({}, r, { x0: Math.min(v.r.x0, r.x0) });
      } else { const nieuw = { kop, t: r.t }; uit.push(nieuw); vorige = { r, uit: nieuw }; }
      in_blok = true;
    }
  }
  // een inleiding in grote letters is geen kop
  return uit.map(r => (r.kop && r.t.length > 140 ? { kop: 0, t: r.t } : r));
}
const onleesbaar = (t) => (t.match(new RegExp(ONBEKEND, 'g')) || []).length;

module.exports = { volgorde, zonderRand, alineas, regels, midden, onleesbaar };
