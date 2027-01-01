/* RTG Thuis, deel "geldzicht": wat er van het geld van een verblijf (./geld.js) op het
   scherm en in een melding komt. Hier wordt niets bewaard en niets geboekt. */
'use strict';

const ONZEKER = 'Er kwam geen bevestiging van je betaling. Is er toch iets afgeschreven, dan gaat dat vanzelf terug naar je RTG Pay.';

module.exports = ({ OPEN, voortgang, totaal, vast, terugTotaal, vrijVanaf, klachtOpen, euro, beleid }) => {
  /* Wat gast en verhuurder van het geld zien. Nooit wie de andere kant is. */
  const somVan = (rij, f) => (rij || []).reduce((s, x) => s + f(x), 0);
  function zicht(b) {
    const onzeker = restzin(b);
    if (!b.viaRtg && !onzeker) return null;
    if (!b.geld) return { onzeker, stand: b.status === OPEN ? 'te-betalen' : b.status === 'aangevraagd' ? 'na-akkoord' : 'niet-betaald',
      totaal: totaal(b) / 100, betaalVoor: b.betaalVoor || null, beleid: beleid(b), delen: voortgang(b) };
    const v = vast(b);
    return { onzeker, stand: v > 0 ? 'vast' : 'klaar', betaald: b.geld.centen / 100, vast: v / 100, terug: terugTotaal(b) / 100,
      naarHost: b.geld.vrij ? b.geld.vrij.centen / 100 : 0,
      ingehouden: somVan(b.geld.inhoud, i => i.centen) / 100, voorschot: somVan(b.geld.voorschot, x => x.centen) / 100, vrijVanaf: vrijVanaf(b), klacht: v > 0 && klachtOpen(b),
      wacht: v > 0 ? b.geld.wacht || null : null };
  }

  // wat de gast leest zolang zijn geld niet terug of niet zeker is; null als er niets speelt
  const restzin = b => (b.delen && !b.geld && b.status !== OPEN ? 'Wat je al betaalde, komt vanzelf terug op je RTG Pay.' : b.poging ? ONZEKER : b.geld && b.geld.plan ? euro(b.geld.plan.centen) + ' komt vanzelf terug op je RTG Pay.'
    : b.geld && b.geld.laat && vast(b) > 0 ? euro(vast(b)) + ' komt vanzelf terug op je RTG Pay.' : null);

  return { zicht, restzin };
};
module.exports.ONZEKER = ONZEKER;
