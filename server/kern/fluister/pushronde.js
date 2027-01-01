/* De halfuurlijkse ronde selecteert kandidaten met één index. Naast ieder die Rahul
   al gebruikt, nemen we leden mee van wie het paspoort binnen een half jaar verloopt -- zodat
   die het seintje ook krijgen zonder Rahul eerst geopend te hebben (alleen die, om geen
   profielen aan te maken die niets te melden hebben).

   ELK LID MET IETS NIEUWS IS EEN EIGEN VASTLEGGING (../../lib/klokbeurt.js). Botst die van een
   ander, dan krijgt niet iedereen zijn melding nog een keer. */
'use strict';
const { klokbeurt } = require('../../lib/klokbeurt');

module.exports = ({ leden, maakSeintjesIndex, nieuweVoor, fluisterPush }) => async function fluisterPushAlle() {
  const idx = maakSeintjesIndex();
  let n = 0;
  for (const k of leden()) {
    if (!nieuweVoor(k, idx).length) continue;
    // De index selecteert alleen kandidaten. Iedere poging leest de bronnen
    // binnen haar eigen beurt, ook na herlezing wegens een commitbotsing.
    const uit = await klokbeurt('fluister', () => fluisterPush(k));
    if (uit) n += uit.gepusht;
  }
  return { ok: true, gepusht: n };
};
