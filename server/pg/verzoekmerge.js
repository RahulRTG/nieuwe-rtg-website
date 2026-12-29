/* Conflictvaste drie-weg-merge voor een HTTP-request.

   De gewone synchronisatiemerge kiest bij twee wijzigingen van hetzelfde
   scalarveld de lokale schrijver. Dat is geschikt voor een write-behind
   gebruikersinterface, maar niet voor een autorisatie- of intrekkingsrequest:
   een verouderde rol mag nooit een nieuwere intrekking overschrijven. Deze
   variant voegt alleen aantoonbaar onafhankelijke velden/items samen. Raken
   beide kanten hetzelfde blad verschillend, dan moet de aanroeper opnieuw
   lezen en faalt de transactie gesloten.

   GELIJK IS NIET ALTIJD DEZELFDE WIJZIGING. Schrijven twee servers tegelijk hetzelfde bedrag bij,
   dan komen ze op dezelfde stand uit, en telde er een. In een geldcollectie botst een getal dat
   beide kanten evenveel veranderden daarom ook. Een collectie die er nog helemaal niet was telt
   niet mee: beide servers zetten dan dezelfde beginstand klaar.

   `wissing` geeft alleen ./verzoekmerge-wissing.js mee; daar staat wat die meer mag, en wat niet. */
'use strict';

const { itemSleutel, soort } = require('../db/merge');
const { exactNodig } = require('../db/voorcheck');
const json = v => JSON.stringify(v);

function conflict(pad) {
  const e = new Error('Dezelfde gegevens zijn gelijktijdig gewijzigd' +
    (pad ? ' bij ' + pad : '') + '; laad opnieuw voordat u deze handeling herhaalt.');
  e.code = 'PG_REQUEST_CONFLICT'; throw e;
}

const isGeld = pad => exactNodig(String(pad || '').split(/[.[]/)[0]);
function getalVeranderd(base, nu) {
  if (typeof nu === 'number') return nu !== base;
  return !!nu && typeof nu === 'object' && Object.keys(nu).some(k => getalVeranderd(base == null ? undefined : base[k], nu[k]));
}

function voegVeilig(base, ons, hun, pad, wissing) {
  if (json(ons) === json(hun)) {
    const heleCollectieNieuw = base === undefined && !/[.[]/.test(String(pad || ''));
    const telde = wissing ? wissing.telde(base, ons)
      : !heleCollectieNieuw && json(ons) !== json(base) && isGeld(pad) && getalVeranderd(base, ons);
    return telde ? conflict(pad) : ons;
  }
  if (json(ons) === json(base)) return hun;
  if (json(hun) === json(base)) return ons;

  const so = soort(ons), st = soort(hun), sb = soort(base);
  if (so !== st || (base !== undefined && sb !== so)) return conflict(pad);
  if (so === 'scalar') return conflict(pad);

  if (so === 'object') {
    const uit = {}, b = base || {};
    const sleutels = new Set([...Object.keys(b), ...Object.keys(ons), ...Object.keys(hun)]);
    for (const k of sleutels) {
      const waarde = voegVeilig(b[k], ons[k], hun[k], pad ? pad + '.' + k : k, wissing);
      if (waarde !== undefined) uit[k] = waarde;
    }
    return uit;
  }

  const b = base || [];
  const lijst = wissing && wissing.lijst(b, ons, hun, pad, (x, y, z, p) => voegVeilig(x, y, z, p, wissing));
  if (lijst) return lijst;
  const keybaar = [b, ons, hun].every(a => Array.isArray(a) && a.every(x => itemSleutel(x) != null));
  if (!keybaar) return conflict(pad);
  const kaart = a => new Map(a.map(x => [itemSleutel(x), x]));
  const mb = kaart(b), mo = kaart(ons), mt = kaart(hun), uit = [];
  const sleutels = new Set([...mb.keys(), ...mo.keys(), ...mt.keys()]);
  for (const k of sleutels) {
    const waarde = voegVeilig(mb.get(k), mo.get(k), mt.get(k), (pad || 'lijst') + '[' + k + ']', wissing);
    if (waarde !== undefined) uit.push(waarde);
  }
  return uit;
}

module.exports = { voegVeilig, conflict };
