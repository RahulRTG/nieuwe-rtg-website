/* Vakwerk, de vorm van een offerte: hoe hij ontstaat en wat elke kant ervan
   ziet. Geen opslag en geen besluiten; die staan in ./pro.js. */
'use strict';
module.exports = ({ crypto, nu }) => {
  function nieuw(s, sessie, { omschrijving, wens }) {
    return { id: 'OF-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      supplierCode: s.code, supplierName: s.name,
      customerKey: sessie.key, customerTier: sessie.tier || null, customerCodename: sessie.codename,
      omschrijving, wens: /^\d{4}-\d{2}-\d{2}$/.test(String(wens || '')) ? wens : null,
      status: 'aangevraagd', at: nu() };
  }

  /* `regels` reist mee naar de klant: een bedrag zonder onderbouwing is precies
     waar de offertebouwer voor bestaat. Null als de zaak alleen een prijs gaf --
     dat mag nog steeds, en oudere offertes hebben niets anders. */
  const publiekLid = o => ({ id: o.id, supplierCode: o.supplierCode, zaak: o.supplierName,
    omschrijving: o.omschrijving, wens: o.wens, status: o.status, prijs: o.prijs || null,
    regels: o.regels || null, btwBedrag: o.btwBedrag != null ? o.btwBedrag : null,
    toelichting: o.toelichting || null, boekingRef: o.boekingRef || null,
    bovenBudget: !!(o.budget && o.prijs > o.budget), at: o.at });
  const publiekZaak = o => ({ id: o.id, klant: o.customerCodename, omschrijving: o.omschrijving,
    wens: o.wens, status: o.status, prijs: o.prijs || null, regels: o.regels || null,
    budget: o.budget || null, indicatie: o.indicatie || null, at: o.at });

  return { nieuw, publiekLid, publiekZaak };
};
