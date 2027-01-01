/* RTG Mall, deelbestand "winkelverloop": wat er met een bestelling gebeurt als de koper
   niet betaalt of de verkoper niet reageert. Geen eigen timer. */
'use strict';
const huisklok = require('../../lib/klok').nu;
const { ONZEKER, DOOD } = require('./winkelbetaling');
const REACTIE_DAGEN = 14, DAG = 86400000;
const BETAAL_MS = 3600000; // zo lang houdt een onbetaalde bestelling de voorraad vast

module.exports = ({ rijen, vind, zet, save, wat, betaling, maand, metGeldTerug, terugZin, aanKoper, aanVerkoper, koperAnnuleert, OPEN }) => {
  /* Het einde als er niets gebeurt. Loopt mee in de uurronde van het huis.
     - een uur niet betaald: de bestelling vervalt en de voorraad komt vrij. Is er
       toch afgeschreven, dan gaat zij gewoon door;
     - twee weken geen reactie van de verkoper: eerst het geld terug, dan vervallen;
     - een terugbetaling die eerder niet lukte, wordt opnieuw geprobeerd;
     - een betaling die pas later blijkt te zijn gelukt, gaat dan alsnog terug. */
  async function verloopBestellingen(tijd) {
    const nu = tijd || huisklok(); let n = 0;
    for (const { id } of rijen().slice()) {
      let o = vind(id); if (!o) continue;
      if (o.status === OPEN && Date.parse(o.at) < nu - BETAAL_MS) {
        if ((betaling.ontvangst(o) || {}).ok && o.customerKey) { if ((await betaling.betaal(o)).ok) n++; continue; }
        zet(o, 'vervallen', 'Er is niet op tijd betaald.'); n++;
        aanKoper(o, 'Uw bestelling ' + wat(o) + ' is vervallen. ' + (o.poging ? ONZEKER : 'Zij is niet betaald. Er is niets afgeschreven.'));
      } else if (o.status === 'nieuw' && o.customerKey && Date.parse(o.at) < nu - REACTIE_DAGEN * DAG) {
        const terug = await metGeldTerug(o, 'verval');
        meldTekort(vind(id), terug);
        o = vind(id); if (terug.error || o.status !== 'nieuw') continue;
        zet(o, 'vervallen', 'De verkoper reageerde niet op tijd.'); n++;
        aanKoper(o, 'De verkoper reageerde niet op uw bestelling ' + wat(o) + '. Zij is vervallen.' + (o.betaling ? terugZin(terug) : ' Er is niets betaald.'));
        aanVerkoper(o, 'Bestelling vervallen', 'U reageerde niet binnen ' + REACTIE_DAGEN + ' dagen op ' + wat(o) + ' van ' + o.codenaam + '.');
      } else if (DOOD.includes(o.status) && o.customerKey && !o.terugbetaald && (o.betaling || betaling.vindWinkelgeld(o))) {
        const r = await metGeldTerug(o, 'verval'); meldTekort(vind(id), r); if (r.ok && r.centen) { n++; aanKoper(o, 'Uw bestelling ' + wat(o) + ' ging niet door.' + terugZin(r)); }
      }
    }
    if (n) save();
    return n;
  }

  // te weinig saldo: de verkoper hoort het een keer, de uurronde blijft het proberen
  function meldTekort(o, uit) {
    if (!o || uit.status !== 402 || o.tekortGemeld || !o.betaling) return;
    o.tekortGemeld = true; save();
    aanVerkoper(o, 'Terugbetalen lukt niet', betaling.euro(o.betaling.centen) + ' voor ' + wat(o) + ' moet terug naar ' + o.codenaam + ', maar uw RTG Pay-saldo is te laag. Vul het aan; RTG probeert het elk uur opnieuw.');
  }

  /* Het lid wist zijn account: wat nog op betaling wacht stopt, en wat al betaald blijkt gaat
     terug zolang zijn rekening nog bestaat (opzet/geldvoorvertrek.js). */
  async function vertrek(key) {
    for (const { id } of rijen().filter(o => o.customerKey === key)) {
      const o = vind(id); if (!o) continue;
      maand.eindig(o, 'vertrokken');
      if (o.status === OPEN) await koperAnnuleert(key, id);
      else if (DOOD.includes(o.status)) await metGeldTerug(o, 'verval');
    }
  }

  // wat hij hoort voor hij zijn account wist (opzet/geldbijwissen.js)
  const onzeker = key => rijen().filter(o => key && o.customerKey === key && !o.terugbetaald).flatMap(o => o.tekortGemeld && o.betaling ? [{ wat: wat(o), tekort: true }]
    : (o.poging && !o.betaling && !(betaling.ontvangst(o) || {}).ok) || maand.onzekereMaand(o) ? [{ wat: wat(o) }] : []);

  return { verloopBestellingen, vertrek, onzeker, REACTIE_DAGEN };
};
