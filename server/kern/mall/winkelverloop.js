/* RTG Mall, deelbestand "winkelverloop": wat er met een bestelling gebeurt als de koper
   niet betaalt of de verkoper niet reageert. Geen eigen timer. */
'use strict';
const huisklok = require('../../lib/klok').nu;
const REACTIE_DAGEN = 14, DAG = 86400000;
const BETAAL_MS = 3600000; // zo lang houdt een onbetaalde bestelling de voorraad vast

module.exports = ({ rijen, vind, zet, save, wat, betaling, metGeldTerug, terugZin, aanKoper, aanVerkoper, OPEN }) => {
  /* Het einde als er niets gebeurt. Loopt mee in de uurronde van het huis.
     - een uur niet betaald: de bestelling vervalt en de voorraad komt vrij. Is er
       toch afgeschreven, dan gaat zij gewoon door;
     - twee weken geen reactie van de verkoper: eerst het geld terug, dan vervallen;
     - een terugbetaling die eerder niet lukte, wordt opnieuw geprobeerd. */
  async function verloopBestellingen(tijd) {
    const nu = tijd || huisklok(); let n = 0;
    for (const { id } of rijen().slice()) {
      let o = vind(id); if (!o) continue;
      if (o.status === OPEN && Date.parse(o.at) < nu - BETAAL_MS) {
        if (o.customerKey && betaling.ontvangst(o)) { if ((await betaling.betaal(o)).ok) n++; continue; }
        zet(o, 'vervallen', 'Er is niet op tijd betaald.'); n++;
        aanKoper(o, 'Uw bestelling ' + wat(o) + ' is vervallen: zij is niet betaald. Er is niets afgeschreven.');
      } else if (o.status === 'nieuw' && o.customerKey && Date.parse(o.at) < nu - REACTIE_DAGEN * DAG) {
        const terug = await metGeldTerug(o, 'verval');
        o = vind(id); if (terug.error || o.status !== 'nieuw') continue;
        zet(o, 'vervallen', 'De verkoper reageerde niet op tijd.'); n++;
        aanKoper(o, 'De verkoper reageerde niet op uw bestelling ' + wat(o) + '. Zij is vervallen.' + (o.betaling ? terugZin(terug) : ' Er is niets betaald.'));
        aanVerkoper(o, 'Bestelling vervallen', 'U reageerde niet binnen ' + REACTIE_DAGEN + ' dagen op ' + wat(o) + ' van ' + o.codenaam + '.');
      } else if (['geannuleerd', 'geweigerd', 'vervallen'].includes(o.status) && o.betaling && !o.terugbetaald && o.customerKey) {
        const r = await metGeldTerug(o, 'verval'); if (r.ok && r.centen) { n++; aanKoper(o, 'Uw bestelling ' + wat(o) + ' ging niet door.' + terugZin(r)); }
      }
    }
    if (n) save();
    return n;
  }

  return { verloopBestellingen, REACTIE_DAGEN };
};
