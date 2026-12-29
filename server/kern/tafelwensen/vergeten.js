/* Vergeten (../vergeten/bestellingen.js): deze gast van elke tafellijst, met zijn
   allergenen en notitie; de anderen houden hun stoel. `anders` geeft voor een
   stoel op twee namen de nieuwe naam, en of het profiel van dit lid erop staat.
   `eigen` is de deur van ../tafelwensen.js: die blijft de eigenaar van de lijst. */
'use strict';

module.exports = (eigen) => (namen, anders) => {
  const uit = [];
  const vol = g => g.allergenen.length || g.wensen.length || g.notitie;
  for (const [supplierCode, rijen] of Object.entries(eigen.kijk('tafelWensen'))) for (const t of Array.isArray(rijen) ? rijen : []) {
    const weg = (t.gasten || []).filter(g => namen.has(g.naam));
    let stond = weg.some(vol);
    if (weg.length) t.gasten = t.gasten.filter(g => !namen.has(g.naam));
    for (const g of t.gasten || []) {
      const nieuw = anders(g.naam);
      if (!nieuw) continue;
      g.naam = nieuw.naam;
      if (nieuw.leeg) { stond = stond || !!vol(g); g.allergenen = []; g.wensen = []; g.notitie = ''; }
    }
    if (namen.has(t.gastvrouw)) t.gastvrouw = null;
    else if (anders(t.gastvrouw)) t.gastvrouw = anders(t.gastvrouw).naam;
    if (stond) uit.push({ supplierCode, tafel: t.tafel, datum: t.wanneer, stond });
  }
  return uit;
};
