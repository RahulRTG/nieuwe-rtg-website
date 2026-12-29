'use strict';
/* Voor nagebouwde collectiepoorten: een vaste bron (server/db/collectie-vast.js)
   geeft bestaande regels bevroren door, net als de echte poort. Een toets die
   ze los doorgeeft, ziet niet dat de bewerker ze toch wijzigt. */
const vries = x => { if (x && typeof x === 'object') { Object.values(x).forEach(vries); Object.freeze(x); } return x; };
const kopie = x => JSON.parse(JSON.stringify(x));
const gewoon = vorm => Object.fromEntries(Object.entries(vorm).map(([k, v]) => [k, v.replace('vaste', '')]));
function bevries(vorm, waarden) {
  for (const k of Object.keys(vorm)) if (vorm[k].startsWith('vaste')) Object.values(waarden[k] || {}).forEach(vries);
  return waarden;
}
/* Bevroren regels horen nooit in de levende data. */
function los(vorm, waarden) {
  for (const k of Object.keys(vorm)) if (vorm[k].startsWith('vaste') && waarden[k]) waarden[k] = kopie(waarden[k]);
  return waarden;
}
module.exports = { gewoon, bevries, los };
