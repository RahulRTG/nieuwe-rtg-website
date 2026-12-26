/* De communicatie-app leest in de taal van het lid.

   De vriendenchat (/api/member/dm) vertaalt elk bericht van de ander naar de
   vaste taal van het account (routes/member/taal.js). Hetzelfde gesprek openen
   in de communicatie-app gaf de brontekst. Dit is dezelfde stap voor
   /api/comm/gesprek, en alleen voor gesprekken tussen leden: een rit, een
   bestelling of een servicezaak heeft zijn eigen module.

   Wie geen taal heeft gekozen, krijgt niets vertaald en er gaat dan ook geen
   tekst naar de vertaler. Een vertaling die mislukt laat de brontekst staan. */
'use strict';

const LEDEN = ['personal', 'group'];

module.exports = (kern) => {
  const taalVan = require('./taal').taalVan(kern.db);
  return async function inTaal(key, gesprek) {
    const taal = taalVan(key);
    if (!taal || !gesprek || !LEDEN.includes(gesprek.soort)) return gesprek;
    const vertaler = require('../../translate');
    const berichten = await Promise.all((gesprek.berichten || []).map(async (m) => {
      if (m.vanMij || !m.tekst) return m;
      try {
        const t = await vertaler.translate(m.tekst, taal, m.lang || undefined);
        return t.translated ? Object.assign({}, m, { tekst: t.text, vertaaldUit: t.from }) : m;
      } catch (e) { return m; }
    }));
    return Object.assign({}, gesprek, { berichten, taal });
  };
};
