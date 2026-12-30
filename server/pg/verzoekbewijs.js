/* TWEE VERZOEKEN DIE TEGELIJK BEWIJS BIJSCHRIJVEN (trustEvidence, ../kern/bewijsvlak).

   Een bevestigde betaling hangt een paar regels aan een keten, en elke regel draagt de vingerafdruk van
   de regel ervoor. Twee betalingen tegelijk beginnen dus na dezelfde regel, en de gewone samenvoeging
   noemde dat een botsing: het geld stond vast, het bewijs van de tweede ging weg. Gemeten op 29 december
   2026, zes betalers tegelijk: van 32 bevestigde betalingen hadden er 6 een regel.

   DE KETEN. Net als bij de auditsporen (./verzoeksporen.js) mag een verzoek hier alleen achteraan bijschrijven.
   Zijn nieuwe regels komen achter wat er nu vastligt, met een verse vingerafdruk. Wat er stond blijft letter
   voor letter staan: een verzoek dat een bestaande regel veranderde of weghaalde, botst.
   DE METINGEN zijn tellers: tellen twee verzoeken tegelijk, dan telt elk van beide.
   DE REST (de records onder hun eigen nummer) volgt de strenge samenvoeging. */
'use strict';

const { voegVeilig, conflict } = require('./verzoekmerge');
const { zonder } = require('./spoorketen');
const { hash, id } = require('../kern/bewijsvlak/canon');

const PAD = 'trustEvidence', SCHAKEL = ['previousHash', 'hash'];
const json = v => JSON.stringify(v);
const isKaart = v => !!v && typeof v === 'object' && !Array.isArray(v);
const lijst = v => (Array.isArray(v) ? v : v == null ? [] : conflict(PAD + '.ledger'));

function ledgerSamen(basis, ons, hun) {
  const b = lijst(basis), o = lijst(ons), h = lijst(hun);
  if (json(o) === json(b)) return h;
  if (o.length < b.length || json(o.slice(0, b.length)) !== json(b)) return conflict(PAD + '.ledger');
  if (json(h) === json(b)) return o;
  // wat een ander erbij zette sinds dit verzoek las; daar kan dezelfde regel al tussen staan (een vroege vastlegging)
  const erbij = json(h[b.length - 1]) === json(b[b.length - 1]) ? h.slice(b.length) : h;
  const al = new Set(erbij.map(r => json(zonder(r, SCHAKEL)))), nummers = new Set(erbij.map(r => r.evidenceRecordId));
  const uit = h.slice(), laatste = new Map(h.map(r => [r.boundary, r.hash]));
  for (const r of o.slice(b.length)) {
    const kern = zonder(r, SCHAKEL);
    if (al.has(json(kern))) continue;
    if (nummers.has(kern.evidenceRecordId))   // hetzelfde moment en dezelfde plek in de rij gaf hetzelfde nummer
      kern.evidenceRecordId = id('record', { boundary: r.boundary, at: r.at, n: uit.length, claim: r.claimId });
    const regel = { ...kern, previousHash: laatste.get(r.boundary) || null };
    regel.hash = hash(regel);
    uit.push(regel); laatste.set(regel.boundary, regel.hash); nummers.add(regel.evidenceRecordId);
  }
  return uit;
}

/* Tellers en hun histogrammen: wat beide kanten erbij telden, komt er allebei bij. */
function tel(b, o, h, pad, naam) {
  if (json(o) === json(b)) return h;
  if (json(h) === json(b)) return o;
  if (typeof o === 'number' && typeof h === 'number') return h + o - (Number(b) || 0);
  if (naam === 'firstAt' || naam === 'lastAt') return !o || !h ? o || h : (o < h) === (naam === 'firstAt') ? o : h;
  if (Array.isArray(o) && Array.isArray(h) && o.length === h.length) return o.map((v, i) => tel(b && b[i], v, h[i], pad));
  if (!isKaart(o) || !isKaart(h)) return conflict(pad);
  const uit = {};
  for (const k of new Set([...Object.keys(h), ...Object.keys(o)])) {
    const v = tel(b && b[k], o[k], h[k], pad + '.' + k, k);
    if (v !== undefined) uit[k] = v;
  }
  return uit;
}

const perVeld = (b, o, h, pad, hoe) => {
  if (![b, o, h].every(v => v === undefined || isKaart(v))) return conflict(pad);
  const uit = {};
  for (const k of new Set([h, o, b].flatMap(v => Object.keys(v || {})))) {
    const v = hoe(k, b && b[k], o && o[k], h && h[k], pad + '.' + k);
    if (v !== undefined) uit[k] = v;
  }
  return uit;
};
const metingen = (k, b, o, h, pad) => (k === 'buckets' || k === 'sequence' ? tel : voegVeilig)(b, o, h, pad);
const deel = (k, b, o, h, pad) => (k === 'ledger' ? ledgerSamen(b, o, h)
  : k === 'metrics' ? perVeld(b, o, h, pad, metingen) : voegVeilig(b, o, h, pad));

module.exports = { voegBewijsSamen: (basis, ons, hun) => perVeld(basis, ons, hun, PAD, deel) };
