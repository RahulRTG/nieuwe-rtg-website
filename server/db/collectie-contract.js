/* Het invoercontract van de bestaande collectiepoort, gedeeld door de drie
   opslaguitwerkingen. Een getypeerde map is expliciet: geen coercie naar een
   KV-naam en geen herstel van corrupte of verwijderde ontvangsten als leeg. */
'use strict';
const { isProxy } = require('node:util').types;
const { isGekeurd } = require('./collectie-vast');
const { fout, kaart, VERBODEN, kopie, maakVergelijk } = require('./collectie-vergelijk');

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
  const vast = new Set(), typen = Object.create(null), sleutels = Reflect.ownKeys(invoer);
  if (!sleutels.length) throw fout('COLLECTIE_CONTRACT', 'Een collectiecontract mag niet leeg zijn.');
  for (const k of sleutels) {
    const d = Object.getOwnPropertyDescriptor(invoer, k);
    if (typeof k !== 'string' || !/^[A-Za-z_$][A-Za-z0-9_$-]{0,119}$/.test(k) ||
        (Object.hasOwn(Object.prototype, k) || k === 'prototype') || !d.enumerable ||
        !Object.hasOwn(d, 'value') || !['lijst', 'kaart', 'teller', 'vastelijst', 'vastekaart'].includes(d.value))
      throw fout('COLLECTIE_CONTRACT', 'Ongeldige collectienaam of type; gebruik lijst, kaart of teller.');
    typen[k] = d.value.replace('vaste', '');
    if (typen[k] !== d.value) vast.add(k);
  }
  sleutels.sort();
  if (vast.size && vergelijking) throw fout('COLLECTIE_VERGELIJK_CONTRACT', 'Een vaste collectie kent geen fysieke vergelijking.');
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
      if (vast.size && isGekeurd(x)) return; // diep bevroren en al gekeurd (./collectie-vast.js)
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
    invoer: Object.freeze({ ...invoer }), isVast: k => vast.has(k), soort: k => typen[k], opties: vergelijking,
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
