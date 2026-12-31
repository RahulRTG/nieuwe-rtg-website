/* RTG Thuis, deel "geldzicht": wat er van het geld van een verblijf (./geld.js) op het
   scherm en in een melding komt. Hier wordt niets bewaard en niets geboekt. */
'use strict';

const ONZEKER = 'Er kwam geen bevestiging van je betaling. Is er toch iets afgeschreven, dan gaat dat vanzelf terug naar je RTG Pay.';

module.exports = ({ OPEN, totaal, vast, terugTotaal, vrijVanaf, klachtOpen, euro, beleid }) => {
  /* Wat gast en verhuurder van het geld zien. Nooit wie de andere kant is. */
  function zicht(b) {
    const onzeker = restzin(b);
    if (!b.viaRtg && !onzeker) return null;
    if (!b.geld) return { onzeker, stand: b.status === OPEN ? 'te-betalen' : b.status === 'aangevraagd' ? 'na-akkoord' : 'niet-betaald',
      totaal: totaal(b) / 100, betaalVoor: b.betaalVoor || null, beleid: beleid(b) };
    const v = vast(b);
    return { onzeker, stand: v > 0 ? 'vast' : 'klaar', betaald: b.geld.centen / 100, vast: v / 100, terug: terugTotaal(b) / 100,
      naarHost: b.geld.vrij ? b.geld.vrij.centen / 100 : 0, vrijVanaf: vrijVanaf(b), klacht: v > 0 && klachtOpen(b),
      wacht: v > 0 ? b.geld.wacht || null : null };
  }

  // wat de gast leest zolang zijn geld niet terug of niet zeker is; null als er niets speelt
  const restzin = b => (b.poging ? ONZEKER : b.geld && b.geld.laat && vast(b) > 0 ? euro(vast(b)) + ' komt vanzelf terug op je RTG Pay.' : null);

  return { zicht, restzin };
};
module.exports.ONZEKER = ONZEKER;
