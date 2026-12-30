/* TWEE MENSEN TEGELIJK AAN DEZELFDE TAFEL (telt op PostgreSQL, waar elk verzoek op zijn eigen kopie werkt).

   Wat er in een horecazaak ook samenkomt, dit blijft waar:
   - open is er nog iets te betalen, dicht is alles betaald, en op een gesplitste of samengevoegde rekening staat niets
     meer. Dus geen toetje op een rekening die net dichtging, en nooit samen meer betaald dan er openstond;
   - een tafel of kamer heeft er hooguit een open. Anders betaalt de ene tafel de bestelling van de andere;
   - een offline bon staat er een keer in, ook als het toestel zijn pakket nog eens stuurt terwijl het eerste nog loopt.

   Wie net te laat was, kijkt in zijn tweede kans opnieuw (../../db/herkans.js) en hoort het in gewone woorden. De regels
   van de gastrekening van het hotel staan in ./foliolaag.js, bij haar eigen rekensom. */
'use strict';

const samenhang = require('../../db/samenhang'), hoogstens = require('../../db/hoogstens');

/* Zeg dit erbij waar er een open gaat of verhuist. `vak` is `rekeningen` of `folios`, `daar` kiest de plek. */
function eenOpen(code, vak, daar) {
  hoogstens('horeca', (h, zaak) => (zaak === code
    ? Object.values(h[vak] || {}).filter(r => r.status === 'open' && daar(r)).length : 0), 1);
}

module.exports = ({ openstaand }) => {
  samenhang('horeca.rekeningen', rek => {
    const over = openstaand(rek);
    if (rek.status === 'open') return over > 0 || !(rek.betalingen || []).length;
    return over === (rek.status === 'oninbaar' ? rek.oninbaar.centen : 0);
  });

  /* En dit waar er offline bonnen bij komen: hoe vaak staat de bon erin die er het vaakst in staat? */
  function bonEenKeer(code) {
    hoogstens('horeca', (h, zaak) => {
      const keer = new Map();
      if (zaak === code) for (const r of Object.values(h.rekeningen)) for (const { clientId } of r.offlineOntvangsten || [])
        keer.set(clientId, (keer.get(clientId) || 0) + 1);
      return [...keer.values()].reduce((meest, n) => Math.max(meest, n), 0);
    }, 1);
  }

  return { eenOpen, bonEenKeer };
};
module.exports.eenOpen = eenOpen;
