/* De fysieke vergelijking van het collectiecontract (./collectie-contract.js):
   losse kopie van de verwachting, en de toets ervan tegen de opgeslagen stand.
   Eigen bestand, want samen zaten ze op de modulegrens. */
'use strict';
const { isProxy } = require('node:util').types;
const { isDeepStrictEqual: gelijk } = require('node:util');
const fout = (code, tekst) => Object.assign(new Error(tekst), { code });
const VERBODEN = new Set(['toJSON', '__proto__', 'constructor', 'prototype']);
const kaart = x => x && typeof x === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(x));

// Losse invoer vóór iedere await; geen getters, proxies of later veranderbare
// verwachtingen. Dit is uitsluitend het opt-in contract, geen nieuwe receiptstore.
function kopie(x, pad = new Set()) {
  if (x === null || ['string', 'boolean'].includes(typeof x) || (typeof x === 'number' && Number.isFinite(x))) return x;
  if (isProxy(x) || (!Array.isArray(x) && !kaart(x)) || pad.has(x))
    throw fout('COLLECTIE_VERGELIJK_CONTRACT', 'Vergelijkingsinvoer moet losse JSON-inhoud zijn.');
  pad.add(x);
  const uit = Array.isArray(x) ? [] : {};
  for (const k of Reflect.ownKeys(x)) {
    if (Array.isArray(x) && k === 'length') continue;
    const d = Object.getOwnPropertyDescriptor(x, k);
    if (typeof k !== 'string' || !d.enumerable || !Object.hasOwn(d, 'value') ||
        VERBODEN.has(k) ||
        (Array.isArray(x) && !/^(0|[1-9]\d*)$/.test(k)))
      throw fout('COLLECTIE_VERGELIJK_CONTRACT', 'Vergelijkingsinvoer bevat een ongeldige eigenschap.');
    uit[k] = kopie(d.value, pad);
  }
  if (Array.isArray(x) && Object.keys(x).length !== x.length)
    throw fout('COLLECTIE_VERGELIJK_CONTRACT', 'Vergelijkingsinvoer bevat lijstgaten.');
  pad.delete(x); return uit;
}
function maakVergelijk(opties, typen, sleutels) {
  // vergelijk: { entries: {kaart: sleutel, ...}, verwacht: [{kaart:
  // {aanwezig:true, waarde}, ...}, ...] }. Alleen bestaande paren; de callback
  // krijgt het exact gematchte alternatief als meta.vergelijking.
  const eis = (goed, code = 'CONTRACT') => { if (!goed) throw fout('COLLECTIE_VERGELIJK_' + code, 'De fysieke collectievergelijking weigert: ' + code + '.'); };
  const v = opties.vergelijk;
  eis(opties.duurzaam === true && Object.keys(opties).every(k => ['duurzaam', 'vergelijk'].includes(k)));
  eis(kaart(v) && Object.keys(v).sort().join() === 'entries,verwacht' && kaart(v.entries));
  eis(sleutels.length === 2 && Object.keys(v.entries).sort().join() === sleutels.join());
  eis(sleutels.every(k => typen[k] === 'kaart' && typeof v.entries[k] === 'string' &&
    v.entries[k].length > 0 && !VERBODEN.has(v.entries[k])));
  eis(Array.isArray(v.verwacht) && v.verwacht.length > 0);
  for (const stand of v.verwacht) {
    eis(kaart(stand) && Object.keys(stand).sort().join() === sleutels.join());
    for (const k of sleutels) eis(kaart(stand[k]) && Object.keys(stand[k]).sort().join() === 'aanwezig,waarde' && stand[k].aanwezig === true);
  }
  const versie = n => (typeof n === 'number' || typeof n === 'string') && /^[1-9]\d*$/.test(String(n)) && Number.isSafeInteger(Number(n));
  const zonder = (w, k) => Object.fromEntries(Object.entries(w).filter(([naam]) => naam !== v.entries[k]));
  return { entries: v.entries,
    audit(lijst, schrijver, deelnemers) {
      eis(Array.isArray(deelnemers) && !deelnemers.length);
      const uit = kopie(lijst), sporen = require('./verzoekspoor').SPOREN;
      eis(Array.isArray(uit) && (!uit.length || schrijver) && uit.every(w => kaart(w) && sporen.includes(w.sleutel)));
      return uit;
    },
    poort(store) {
      eis(['sqlite', 'postgres'].includes(store), 'OPSLAG');
      eis(!require('./verzoekcontext').huidige()?.open, 'VERZOEK');
    },
    basis(k, rij, fysiek, data, json, versies) {
      eis(!!rij && !rij.deleted && !rij.weg && versie(rij.ver), 'BRON');
      if (json.has(k)) {
        eis(versie(versies.get(k)) && Number(versies.get(k)) <= Number(rij.ver), 'BRON');
        eis(Object.hasOwn(data, k) && gelijk(JSON.parse(json.get(k)), JSON.parse(JSON.stringify(data[k]))), 'LOKAAL');
        if (Number(versies.get(k)) === Number(rij.ver)) eis(gelijk(JSON.parse(json.get(k)), fysiek), 'BRON');
      } else eis(!versies.has(k) && !Object.hasOwn(data, k), 'LOKAAL');
      return fysiek;
    },
    toets(waarden) {
      const index = v.verwacht.findIndex(stand => sleutels.every(k =>
        Object.hasOwn(waarden[k], v.entries[k]) && gelijk(waarden[k][v.entries[k]], stand[k].waarde)));
      eis(index >= 0, 'CONFLICT'); return index;
    },
    uit(waarden, standen) {
      for (const s of standen) eis(Object.hasOwn(waarden[s.k], v.entries[s.k]) &&
        gelijk(zonder(waarden[s.k], s.k), zonder(JSON.parse(s.jsonVoor), s.k)), 'SCHRIJFSET');
    }
  };
}

module.exports = { fout, kaart, VERBODEN, kopie, maakVergelijk };
