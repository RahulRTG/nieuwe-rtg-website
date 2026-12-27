/* Een expliciete domeinweigering retourneert pas na bevestigde rollback een
   eigen uitkomst. Een foutobject wordt nooit bewijs: connect-, schrijf- en
   publicatiefouten blijven uitzonderingen, ook bij hergebruik van dat object. */
'use strict';
const verzoeken = new WeakMap(), uitkomsten = new WeakMap();
const kopie = x => JSON.parse(JSON.stringify(x));
function weiger(antwoord) {
  const e = new Error('De collectiebewerking is afgewezen.');
  verzoeken.set(e, kopie(antwoord));
  throw e;
}
function poging(uitvoeren) {
  let callbackFout, teruggedraaid = false;
  const stap = {
    bewerk(werk) {
      try {
        const uit = werk();
        if (uitkomsten.has(uit)) throw new Error('De bewerker mag geen eerdere afwijzingsuitkomst teruggeven.');
        return uit;
      } catch (e) { callbackFout = e; throw e; }
    },
    terug(e) { teruggedraaid = e === callbackFout; }
  };
  const fout = e => {
    if (e !== callbackFout || !teruggedraaid || !verzoeken.has(e)) throw e;
    const uit = Object.freeze({});
    uitkomsten.set(uit, kopie(verzoeken.get(e)));
    return uit;
  };
  try {
    const uit = uitvoeren(stap);
    return uit && typeof uit.then === 'function' ? uit.catch(fout) : uit;
  } catch (e) { return fout(e); }
}
function afgewezen(uit) { return uitkomsten.has(uit); }
function uitkomst(uit) { return afgewezen(uit) ? kopie(uitkomsten.get(uit)) : null; }
module.exports = { weiger, poging, afgewezen, uitkomst };
