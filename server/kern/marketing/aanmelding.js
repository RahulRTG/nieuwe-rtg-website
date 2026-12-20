/* POST VAN EEN ZAAK: WIE HEEFT ZICH AANGEMELD (MARKETING.md par. 3.2, besluit
   van de eigenaar van 20 december 2026: alleen na aanmelding).

   Een draaiboekmail van een zaak gaat alleen naar een lid dat zich ZELF voor
   post van die zaak heeft aangemeld. Kopen is geen aanmelding, volgen op De
   Salon ook niet: toestemming is een eigen handeling, per zaak, en het lid
   trekt haar in met dezelfde knop.

   WAT HIER STAAT EN WAT NIET.
   - Per zaak per codenaam: aan of uit, en wanneer. Het moment van aanmelden
     blijft staan na afmelden: dat is het bewijs dat er ooit toestemming was en
     wanneer ze eindigde. Er staat geen reden, geen score en geen label.
   - Een zaak ziet hier nooit WIE er aangemeld is, alleen hoeveel; de namen
     gaan pas bij het verzenden mee, en dan alleen naar RTMAIL.
   - Codenaam, nooit een echte naam (privacy by design).

   Dit bestand bezit `zaakpost`; lezen schept niets. */
'use strict';

const MAX_PER_LID = 500;

module.exports = ({ db, save }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/aanmelding', bezit: { zaakpost: 'kaart' } });
  const { datum } = require('../../lib/klok');
  const nu = () => datum().toISOString();
  const schoon = (t) => String(t == null ? '' : t).trim().slice(0, 80);

  /* Zet de aanmelding van een lid voor een zaak aan of uit. */
  function zet(zaakCode, codenaam, aan) {
    const z = schoon(zaakCode), c = schoon(codenaam);
    if (!z || !c) return { error: 'Voor welke zaak en welk lid?', status: 400 };
    const huidig = (eigen.kijk('zaakpost')[z] || {})[c];
    if (aan && !(huidig && huidig.aan)) {
      const telling = Object.values(eigen.kijk('zaakpost')).filter((per) => per[c] && per[c].aan).length;
      if (telling >= MAX_PER_LID) return { error: 'U bent al voor ' + MAX_PER_LID + ' zaken aangemeld.', status: 409 };
    }
    if (!aan && !(huidig && huidig.aan)) return { ok: true, aan: false };
    if (aan && huidig && huidig.aan) return { ok: true, aan: true, sinds: huidig.op };
    const alles = eigen.bak('zaakpost');
    const per = (alles[z] = alles[z] || {});
    per[c] = aan ? { aan: true, op: nu(), af: null } : { ...per[c], aan: false, af: nu() };
    save();
    return { ok: true, aan: !!aan, sinds: aan ? per[c].op : null };
  }

  /* De zaken waarvoor dit lid aangemeld is, voor zijn eigen overzicht. */
  function aanmeldingenVan(codenaam) {
    const c = schoon(codenaam);
    if (!c) return [];
    const uit = [];
    for (const [zaak, per] of Object.entries(eigen.kijk('zaakpost'))) {
      if (per[c] && per[c].aan) uit.push({ zaak, sinds: per[c].op });
    }
    return uit.sort((a, b) => a.zaak.localeCompare(b.zaak));
  }

  /* De codenamen die NU aangemeld zijn voor deze zaak. Alleen voor de uitgang
     bij het verzenden en voor de telling; nooit naar een scherm van de zaak. */
  function aangemeld(zaakCode) {
    const per = eigen.kijk('zaakpost')[schoon(zaakCode)] || {};
    return Object.keys(per).filter((c) => per[c] && per[c].aan).sort();
  }

  return { zet, aanmeldingenVan, aangemeld };
};
