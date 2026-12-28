/* De halfuurlijkse ronde over alle gebruikers: een index, een datapass. Naast ieder die Rahul
   al gebruikt, nemen we leden mee van wie het paspoort binnen een half jaar verloopt -- zodat
   die het seintje ook krijgen zonder Rahul eerst geopend te hebben (alleen die, om geen
   profielen aan te maken die niets te melden hebben).

   ELK LID MET IETS NIEUWS IS EEN EIGEN VASTLEGGING (../../lib/klokbeurt.js). Botst die van een
   ander, dan krijgt niet iedereen zijn melding nog een keer. */
'use strict';
const { klokbeurt } = require('../../lib/klokbeurt');

module.exports = ({ db, dagenTot, maakSeintjesIndex, nieuweVoor, fluisterPush }) => async function fluisterPushAlle() {
  const idx = maakSeintjesIndex();
  const keys = new Set(Object.keys(db.data.fluister || {}));
  const profs = ((db.data.onboarding || {}).profielen) || {};
  for (const k in profs) {
    const vv = profs[k] && profs[k].paspoort && profs[k].paspoort.vervaldatum;
    if (vv && dagenTot(vv) <= 183) keys.add(k);
  }
  let n = 0;
  for (const k of keys) {
    if (!nieuweVoor(k, idx).length) continue;
    const uit = await klokbeurt('fluister', () => fluisterPush(k, idx));
    if (uit) n += uit.gepusht;
  }
  return { ok: true, gepusht: n };
};
