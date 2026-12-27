/* Een expliciete domeinweigering is pas een veilige uitkomst nadat de opslag
   deze poging vóór COMMIT heeft teruggedraaid. Publieke foutvelden zijn geen
   bewijs. Elke poging onthoudt haar eigen callbackworp en bevestigde rollback. */
'use strict';
const bekend = new WeakMap();
const kopie = x => JSON.parse(JSON.stringify(x));
function weiger(antwoord) {
  const e = new Error('De collectiebewerking is afgewezen.');
  bekend.set(e, { antwoord: kopie(antwoord), bevestigd: false });
  throw e;
}
function poging(uitvoeren) {
  let callbackFout, teruggedraaid = false;
  const stap = {
    bewerk(werk) {
      try { return werk(); } catch (e) { callbackFout = e; throw e; }
    },
    terug(e) { teruggedraaid = e === callbackFout; }
  };
  const fout = e => {
    const s = bekend.get(e);
    if (s) s.bevestigd = e === callbackFout && teruggedraaid;
    throw e;
  };
  try {
    const uit = uitvoeren(stap);
    return uit && typeof uit.then === 'function' ? uit.catch(fout) : uit;
  } catch (e) { return fout(e); }
}
function afgewezen(e) { return bekend.get(e)?.bevestigd === true; }
function uitkomst(e) { return afgewezen(e) ? kopie(bekend.get(e).antwoord) : null; }
module.exports = { weiger, poging, afgewezen, uitkomst };
