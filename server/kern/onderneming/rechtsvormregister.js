/* HET REGISTER VAN RECHTSVORMEN BIJWERKEN. Afgesplitst van ./rechtsvormwacht.js: daar staat hoe een wijziging
   binnenkomt en wordt bewaard, hier wat zij aan het register mag doen. De drie grendels staan in de kop daar.

   Het register (./rechtsvorm.js) is geheugen van dit proces: de ingebouwde tabel, met de bewaarde wijzigingen
   eroverheen. `projecteer` zet het neer zoals het is opgeslagen: na een start, als een wijziging toch niet werd
   vastgelegd, en als een andere server er een doorvoerde. */
'use strict';

const RV = require('./rechtsvorm');
const { kopie } = require('../../db/terugdraaien');

const TEKSTEN = { label: 90, kort: 30, aansprakelijk: 300 };
const MAX_STAPPEN = 25;
const MAX_STAP = 140;

const schoonTekst = (v, max) => String(v).replace(/[<>]/g, '').trim().slice(0, max);
const isLandcode = (v) => typeof v === 'string' && /^[A-Z]{2}$/.test(v);

/* De caps uit een update: alleen wat in het woordenboek staat, ontdubbeld. */
const filterCaps = (lijst) => (Array.isArray(lijst)
  ? [...new Set(lijst.filter(c => RV.CAPS_WOORDENBOEK.includes(c)))] : null);

const filterStappen = (lijst) => (Array.isArray(lijst)
  ? lijst.filter(s => typeof s === 'string' && s.trim())
    .map(s => schoonTekst(s, MAX_STAP)).slice(0, MAX_STAPPEN) : null);

/* Een BESTAANDE vorm bijwerken. Geeft terug wat er echt veranderde, zodat de
   overlay alleen draagt wat hij ook heeft gedaan. */
function werkBij(vorm, velden) {
  const wijz = {};
  for (const [veld, waarde] of Object.entries(velden)) {
    if (TEKSTEN[veld] && typeof waarde === 'string' && waarde.trim()) {
      const s = schoonTekst(waarde, TEKSTEN[veld]);
      if (vorm[veld] !== s) { vorm[veld] = s; wijz[veld] = s; }
    } else if (veld === 'oprichting') {
      const st = filterStappen(waarde);
      if (st && st.length && JSON.stringify(vorm.oprichting) !== JSON.stringify(st)) {
        vorm.oprichting = st; wijz.oprichting = st;
      }
    } else if (veld === 'caps') {
      const c = filterCaps(waarde);
      if (c && JSON.stringify(vorm.caps) !== JSON.stringify(c)) { vorm.caps = c; wijz.caps = c; }
    } else if (veld === 'verboden') {
      /* Grendel 1: alleen erbij. Zie de kop. */
      const nieuw = filterCaps(waarde) || [];
      const erbij = nieuw.filter(v => !vorm.verboden.includes(v));
      if (erbij.length) { vorm.verboden = vorm.verboden.concat(erbij); wijz.verboden = vorm.verboden.slice(); }
    }
    /* rechtspersoon, notarieel en land staan hier NIET: grendel 3. */
  }
  return wijz;
}

/* Een NIEUWE vorm. Alles wat een lezer nodig heeft moet erin staan; een halve
   rechtsvorm is erger dan geen, want hij verschijnt wel in de keuzelijst. */
function maakNieuw(id, v) {
  if (!/^[a-z]{2}-[a-z0-9-]{2,40}$/.test(id)) return null;
  if (typeof v.label !== 'string' || !v.label.trim()) return null;
  if (typeof v.rechtspersoon !== 'boolean') return null;
  if (!isLandcode(v.land)) return null;
  const oprichting = filterStappen(v.oprichting);
  if (!oprichting || !oprichting.length) return null;
  return {
    land: v.land, label: schoonTekst(v.label, TEKSTEN.label),
    kort: typeof v.kort === 'string' && v.kort.trim() ? schoonTekst(v.kort, TEKSTEN.kort) : id,
    rechtspersoon: v.rechtspersoon, notarieel: v.notarieel === true,
    aansprakelijk: typeof v.aansprakelijk === 'string' && v.aansprakelijk.trim()
      ? schoonTekst(v.aansprakelijk, TEKSTEN.aansprakelijk)
      : 'De aansprakelijkheid van deze rechtsvorm staat niet in onze bron. Ga hem na bij een adviseur ter plaatse.',
    caps: filterCaps(v.caps) || [], verboden: filterCaps(v.verboden) || [],
    oprichting, nieuwUitBron: true
  };
}

/* De ingebouwde vorm plus de bewaarde wijziging, langs dezelfde grendels als toen zij binnenkwam. `ook` zijn vormen
   die op het register zijn veranderd zonder dat het is bewaard: ook die gaan terug naar wat er staat. */
function maakProjectie() {
  const BASIS = kopie(RV.RECHTSVORMEN), geraakt = new Set();
  return (wijzigingen, ook = []) => {
    const staat = wijzigingen || {};
    for (const id of new Set([...Object.keys(staat), ...geraakt, ...ook])) {
      geraakt.add(id);
      const w = Object.hasOwn(staat, id) ? staat[id] : null;
      const vorm = Object.hasOwn(BASIS, id) ? kopie(BASIS[id]) : w && maakNieuw(id, w);
      if (vorm && w && Object.hasOwn(BASIS, id)) werkBij(vorm, w);
      if (vorm) RV.RECHTSVORMEN[id] = vorm; else delete RV.RECHTSVORMEN[id];
    }
  };
}

module.exports = { werkBij, maakNieuw, maakProjectie };
