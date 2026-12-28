/* Het invoercontract van de bestaande collectiepoort, gedeeld door de drie
   opslaguitwerkingen. Een getypeerde map is expliciet: geen coercie naar een
   KV-naam en geen herstel van corrupte of verwijderde ontvangsten als leeg. */
'use strict';
const { isProxy } = require('node:util').types;
const { isDeepStrictEqual: gelijk } = require('node:util');
const fout = (code, tekst) => Object.assign(new Error(tekst), { code });
const VERBODEN = new Set(['toJSON', '__proto__', 'constructor', 'prototype']);
const kaart = x => x && typeof x === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(x));

module.exports = function collectieContract(invoer, werk, opties) {
  const vergelijking = opties && (isProxy(opties) || 'vergelijk' in Object(opties))
    ? kopie(opties) : null;
  if (typeof werk !== 'function') throw fout('COLLECTIE_CONTRACT', 'Collectietransactie vereist een synchrone bewerker.');
  if (typeof invoer === 'string') {
    if (vergelijking) throw fout('COLLECTIE_VERGELIJK_CONTRACT', 'Fysieke vergelijking vereist twee getypeerde kaarten.');
    const sleutel = invoer.trim();
    if (!sleutel || sleutel.length > 120) throw fout('COLLECTIE_CONTRACT', 'Ongeldige collectiesleutel.');
    return { getypeerd: false, sleutels: [sleutel], leeg: () => ({}),
      controleer: () => {}, verwijderd: () => {}, controleerMap: () => {} };
  }
  if ((vergelijking && isProxy(invoer)) || !kaart(invoer)) throw fout('COLLECTIE_CONTRACT', 'Een collectiecontract vereist een eigen map van typen.');
  const typen = Object.create(null), sleutels = Reflect.ownKeys(invoer);
  if (!sleutels.length) throw fout('COLLECTIE_CONTRACT', 'Een collectiecontract mag niet leeg zijn.');
  for (const k of sleutels) {
    const d = Object.getOwnPropertyDescriptor(invoer, k);
    if (typeof k !== 'string' || !/^[A-Za-z_$][A-Za-z0-9_$-]{0,119}$/.test(k) ||
        (Object.hasOwn(Object.prototype, k) || k === 'prototype') || !d.enumerable ||
        !Object.hasOwn(d, 'value') || !['lijst', 'kaart', 'teller'].includes(d.value))
      throw fout('COLLECTIE_CONTRACT', 'Ongeldige collectienaam of type; gebruik lijst, kaart of teller.');
    typen[k] = d.value;
  }
  sleutels.sort();
  /* `vlag.vreemd`: een geneste Proxy, of een prototype dat JSON.parse niet
     geeft (ook rawJSON: prototype null). Het oordeel verandert niet. */
  function controleer(k, waarde, vlag) {
    if (typen[k] === 'teller') {
      if (!Number.isSafeInteger(waarde) || waarde < 0)
        throw fout('COLLECTIE_TYPE', 'De teller ' + k + ' vereist een niet-negatief veilig geheel getal.');
      return;
    }
    if (typen[k] === 'lijst' ? !Array.isArray(waarde) : !kaart(waarde))
      throw fout('COLLECTIE_TYPE', 'De collectie ' + k + ' heeft niet de afgesproken containervorm.');
    // Controleer ook inhoud: JSON laat undefined/functies/arraymetadata weg.
    // Dat mag geen opgeslagen ontvangst simuleren. Geen getters/toJSON,
    // exotische objecten, niet-eindige getallen, gaten of cyclische structuren.
    const gezien = new Set();
    function json(x) {
      if (x === null || ['string', 'boolean'].includes(typeof x)) return;
      if (typeof x === 'number' && Number.isFinite(x)) return;
      const lijst = Array.isArray(x);
      if ((!lijst && !kaart(x)) || gezien.has(x))
        throw fout('COLLECTIE_TYPE', 'De collectie ' + k + ' bevat niet-opslagbare inhoud.');
      gezien.add(x);
      if (vlag && x !== waarde && (isProxy(x) || Object.getPrototypeOf(x) !== (lijst ? Array.prototype : Object.prototype)))
        vlag.vreemd = true;
      const namen = Reflect.ownKeys(x);
      if (lijst && namen.length !== x.length + 1)
        throw fout('COLLECTIE_TYPE', 'De collectie ' + k + ' bevat lijstgaten of metadata.');
      // ownKeys geeft eerst de indexen, oplopend: dit bewijst 0 t/m n-1
      const n = x.length, dicht = lijst && namen[n] === 'length' && (n === 0 || namen[n - 1] === String(n - 1));
      for (const naam of namen) {
        if (lijst && naam === 'length') continue;
        const d = Object.getOwnPropertyDescriptor(x, naam);
        if (typeof naam !== 'string' || !d.enumerable || !Object.hasOwn(d, 'value') ||
            VERBODEN.has(naam) ||
            (lijst && !dicht && (!/^(0|[1-9]\d*)$/.test(naam) || Number(naam) >= x.length)))
          throw fout('COLLECTIE_TYPE', 'De collectie ' + k + ' bevat niet-opslagbare eigenschappen.');
        const w = d.value;
        if (typeof w !== 'string') json(w);
      }
      gezien.delete(x);
    }
    json(waarde);
  }
  const vergelijk = vergelijking && maakVergelijk(vergelijking, typen, sleutels);
  return { getypeerd: true, sleutels, vergelijk,
    invoer: Object.freeze({ ...typen }), opties: vergelijking,
    context: (paren, stand) => Object.freeze({ bestaat: Object.freeze(Object.fromEntries(paren)),
      ...(vergelijk ? { vergelijking: stand } : {}) }),
    leeg: k => typen[k] === 'lijst' ? [] : typen[k] === 'teller' ? 0 : {}, controleer,
    isTeller: k => typen[k] === 'teller',
    tellerSamen(k, basis, live, opgeslagen) {
      // Alleen de fysieke teller telt. Onbevestigde lokale nummering mag
      // niet stil een nieuwe allocatie of een lager nummer overschrijven.
      if (live !== basis && live !== opgeslagen)
        throw fout('COLLECTIE_TELLER_CONFLICT', 'De teller ' + k + ' bevat onbevestigd lokaal werk.');
      return opgeslagen;
    },
    verwijderd: k => { throw fout('COLLECTIE_VERWIJDERD', 'De collectie ' + k + ' is verwijderd; herstel is vereist.'); },
    controleerMap(waarden) {
      if (Reflect.ownKeys(waarden).length !== sleutels.length)
        throw fout('COLLECTIE_TYPE', 'De bewerker mag alleen de afgesproken collecties bewerken.');
      for (const k of sleutels) {
        const d = Object.getOwnPropertyDescriptor(waarden, k);
        if (!d || !Object.hasOwn(d, 'value')) throw fout('COLLECTIE_TYPE', 'Een afgesproken collectie ontbreekt.');
        controleer(k, d.value);
      }
    }
  };
};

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
    v.entries[k].length > 0 && !['__proto__', 'constructor', 'prototype', 'toJSON'].includes(v.entries[k])));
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
