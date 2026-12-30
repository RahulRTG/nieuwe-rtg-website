'use strict';
module.exports = ({ isVak, crypto, nu }) => {
  // Alleen aangeroepen binnen de gezamenlijke collectiepoort. Mall bezit de
  // aanvraag; Vakwerk bouwt en bezit de offerte. Geen tweede werkadministratie.
  function offerteUitAanvraag(w, a, s) {
    if (!isVak(s)) return { status: 409, error: 'Deze zaak heeft geen Vakwerk-offertes.' };
    const eerder = w.vakOffertes.find(o => o.aanvraagId === a.id && !['afgewezen', 'ingetrokken'].includes(o.status)); // een vervallen offerte telt niet meer mee
    if (eerder) return eerder.supplierCode === s.code && eerder.customerKey === a.key
      ? { id: eerder.id } : { status: 409, error: 'Deze aanvraag heeft al een andere offerte.' };
    if (w.vakOffertes.length >= 5000) return { status: 503, error: 'Nieuwe offertes zijn tijdelijk niet beschikbaar.' };
    const o = { id: 'OF-' + crypto.randomBytes(10).toString('hex').toUpperCase(),
      aanvraagId: a.id, aanvraagVersie: a.versie, supplierCode: s.code, supplierName: s.name,
      customerKey: a.key, customerTier: a.tier, customerCodename: a.codename,
      omschrijving: a.wat, wens: a.wanneer, budget: a.budget,
      status: 'aangevraagd', at: nu() };
    w.vakOffertes.unshift(o);
    return { id: o.id };
  }

  return offerteUitAanvraag;
};
