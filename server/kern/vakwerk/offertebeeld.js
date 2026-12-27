'use strict';
module.exports = db => {
  /* `regels` reist mee naar de klant: een bedrag zonder onderbouwing is precies
     waar de offertebouwer voor bestaat. Null als de zaak alleen een prijs gaf --
     dat mag nog steeds, en oudere offertes hebben niets anders. */
  // De prijs is die van de zaak: `bron` zegt uit wiens aanbod het bedrag komt.
  const publiekLid = o => ({ id: o.id, bron: 'aanbod:' + o.supplierCode, supplierCode: o.supplierCode, zaak: o.supplierName,
    omschrijving: o.omschrijving, wens: o.wens, status: o.status, prijs: o.prijs || null, budget: o.budget || null, bovenBudget: !!(o.budget && o.prijs > o.budget),
    regels: o.regels || null, btwBedrag: o.btwBedrag != null ? o.btwBedrag : null,
    toelichting: o.toelichting || null, boekingRef: o.boekingRef || null, at: o.at, aanvraagId: o.aanvraagId || null, versie: o.versie || 1,
    afspraak: o.afspraak || null, geldigTot: o.geldigTot || null, boekingStatus: o.boekingRef
      ? (db.data.boekingen || []).find(b => b.ref === o.boekingRef)?.status || 'onbekend' : null });
  const publiekZaak = o => ({ id: o.id, bron: 'aanbod:' + o.supplierCode, klant: o.customerCodename, omschrijving: o.omschrijving,
    wens: o.wens, status: o.status, prijs: o.prijs || null, budget: o.budget || null, bovenBudget: !!(o.budget && o.prijs > o.budget), regels: o.regels || null, at: o.at, aanvraagId: o.aanvraagId || null, versie: o.versie || 1,
    afspraak: o.afspraak || null, geldigTot: o.geldigTot || null, boekingStatus: o.boekingRef
      ? (db.data.boekingen || []).find(b => b.ref === o.boekingRef)?.status || 'onbekend' : null });

  return { publiekLid, publiekZaak };
};
