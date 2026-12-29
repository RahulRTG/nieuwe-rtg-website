/* EEN BON DIE OPEN BLEEF, KRIJGT ALSNOG ZIJN UITKOMST (elke vijf minuten, ../../opzet/start.js).

   Valt het antwoord van een betaling weg en komt de klant niet terug, dan staat er een bon open: de omzet telt mee, het
   stuk is van de plank, en niemand weet of er betaald is. De betaling weet het wel (`naloop`, ../pay/kas-claim.js).
   Betaald: de bon wordt afgesloten en krijgt zijn factuur. Niets geboekt: hij draait terug. Weet het grootboek het
   zelf nog niet, dan blijft hij open tot de volgende ronde.

   PAS NA TIEN MINUTEN, want een betaalcode leeft er vijf: daarna begint er geen betaling meer voor deze bon. En alleen
   de eerste dag: de betaling bewaart haar uitkomst twee dagen, en daarna zegt "niets geboekt" niets meer. Wat dan nog
   openstaat, draait een manager zelf terug (./annulering.js). */
'use strict';
const { klokbeurt } = require('../../lib/klokbeurt');
const { maakFactuurVoorLid } = require('../lidacties/factuur');
const { factuurVan } = require('./afrekenen');
const VAN = 10 * 60000, TOT = 24 * 3600000;   // TOT is ook WACHT_MS in ./annulering.js

module.exports = ({ db, findSupplier, bonnen, sluit, terug }) => {
  function wachtend() {
    const uit = [];
    for (const code of Object.keys(db.data.posSales || {})) for (const b of bonnen(code)) {
      const oud = Date.now() - Date.parse(b.at);
      if (oud >= 2 * TOT) break;   // nieuwste vooraan, en een bon die terugkwam (./afrekenen.js) staat hooguit een dag te hoog
      if (b.betaling && oud >= VAN && oud < TOT) uit.push([code, b.id]);
    }
    return uit;
  }
  return async function openBonnen({ naloop, facturatie }) {
    const factuur = maakFactuurVoorLid(facturatie);
    for (const [code, id] of wachtend()) await klokbeurt('open-bon', async () => {
      const s = findSupplier(code), bon = s && bonnen(code).find(b => b.id === id);
      if (!bon || !bon.betaling) return;
      const vast = JSON.parse(JSON.stringify(bon)), u = await naloop({ supplierCode: code, bon: id });
      if (u.bezig) return;
      if (!u.ok) return terug(s, vast);
      const r = await sluit(s, vast, u.van);
      if (r.ok && !r.herhaald) await factuur(factuurVan(findSupplier(code), r.sale));
    });
  };
};
