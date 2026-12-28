/* Zet expliciete looninvoer om in geclassificeerde regels en tussenstappen.
   Onbekende of onvolledige componenten blijven fouten; er wordt niets geschat. */
'use strict';
const { rondCenten } = require('./motor-grondslag');
const { eigenVeld } = require('../util');
module.exports = ({ invoer, contract, componenten }) => {
  const comp = componenten;
  const stappen = [];
  const regels = [];
  const onbekend = [];

  /* 1. De invoer naar regels. Een component die niet in het register staat
        wordt NIET stilzwijgend genegeerd en ook niet gegokt: hij komt als
        bezwaar terug. Een bedrag zonder classificatie is precies wat er niet
        op een loonstrook hoort. */
  for (const rij of (invoer || [])) {
    const c = eigenVeld(comp, rij.component);
    if (!c) { onbekend.push(rij.component); continue; }
    let centen = rij.centen;
    if (centen == null && rij.aantal != null) {
      const tarief = rij.tariefCenten != null ? rij.tariefCenten : contract.uurloonCenten;
      centen = rondCenten(rij.aantal * tarief);
      stappen.push({ stap: rij.component, uitleg: rij.aantal + ' x ' + tarief + ' cent', centen });
    }
    if (centen == null) { onbekend.push(rij.component + ' (geen aantal en geen bedrag)'); continue; }
    regels.push({ component: rij.component, naam: c.naam, soort: c.soort,
      aantal: rij.aantal != null ? rij.aantal : null, centen: rondCenten(centen),
      grootboek: c.grootboek || null });
  }
  return { regels, stappen, onbekend };
};
