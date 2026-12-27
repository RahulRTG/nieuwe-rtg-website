/* Een expliciete domeinweigering is pas een veilige uitkomst nadat de opslag
   deze poging vóór COMMIT heeft teruggedraaid. Publieke foutvelden zijn geen
   bewijs. De opslag wist een eerdere bevestiging vóór iedere rollbackpoging. */
'use strict';
const bekend = new WeakMap();
const kopie = x => JSON.parse(JSON.stringify(x));
function weiger(antwoord) {
  const e = new Error('De collectiebewerking is afgewezen.');
  bekend.set(e, { antwoord: kopie(antwoord), bevestigd: false });
  throw e;
}
function markeer(e, bevestigd) {
  const s = bekend.get(e);
  if (s) s.bevestigd = bevestigd === true;
}
function afgewezen(e) { return bekend.get(e)?.bevestigd === true; }
function uitkomst(e) { return afgewezen(e) ? kopie(bekend.get(e).antwoord) : null; }
module.exports = { weiger, markeer, afgewezen, uitkomst };
