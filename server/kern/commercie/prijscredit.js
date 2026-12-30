/* DE CREDITNOTA BIJ EEN BETAALD PRIJSVERSCHIL (de ledenprijsgarantie), een per melding.
   Hoe het stuk ontstaat staat in ./creditstuk.js; hier staat welke regel en hoeveel.
   Heeft de zaak die regel zelf al gecrediteerd, dan komt er hoogstens de rest bij. */
'use strict';
const { boekCredit, werkAf } = require('./creditstuk');

function maakPrijscredit({ facturen, save, prijsmeldingen, facturatie, verkoopVan, tijd }) {
  const boek = m => {
    const items = (verkoopVan(m) || {}).items || [], plek = Math.max(0, items.findIndex(i => i.id === m.itemId));
    return boekCredit(facturatie, tijd, { code: m.supplierCode, ref: m.ref, merk: 'prijs:' + m.id, actor: 'RTG ledenprijsgarantie',
      reden: 'Prijsverschil teruggegeven volgens de ledenprijsgarantie.', terugReden: 'Bijgeschreven op het RTG Pay-saldo van het lid.',
      referentie: m.boekingRef || m.id,
      kies: ruimte => ruimte[plek] && [{ bronRegel: plek, bedragMinor: Math.min(m.rechtgezetCenten, ruimte[plek].resterendMinor) }] });
  };
  return { crediteer: () => werkAf({ facturatie, facturen, save, boek, open: prijsmeldingen.teCrediteren(),
    sleutel: m => m.supplierCode + '|' + m.ref, klaar: (m, stuk) => { m.creditnota = stuk; } }) };
}

module.exports = { maakPrijscredit };
