/* Afzonderlijke dealbeelden voor koper en dealer. Het klantbeeld
   bevat geen interne klantcode of dealerwens; de dealketen blijft de schrijver. */
'use strict';
module.exports = ({ deals, findSupplier, magVerkopen, verKijk, publiekeAuto, KLAAR }) => {
  /* ---- beelden ---- */
  function klantDeal(d) {
    return { ref: d.ref, soort: d.soort, supplierCode: d.supplierCode, supplierNaam: d.supplierNaam, autoNaam: d.autoNaam,
      status: d.status, moment: d.moment || null, vraagprijs: d.vraagprijs || null, prijs: d.prijs || null, bod: d.bod || null,
      inruil: d.inruil || null, concierge: !!d.concierge, adres: d.adres || '', contract: d.contract ? d.contract.tekst : null,
      getekend: !!(d.contract && d.contract.getekend), at: d.at, stappen: d.stappen };
  }
  function dealerDeal(d) { return Object.assign(klantDeal(d), { codenaam: d.codenaam, wens: d.wens || null }); }
  function mijnDeals(key) { return deals().filter(d => d.key === key).slice(0, 40).map(klantDeal); }
  function dealerInbox(code) {
    const l = deals().filter(d => d.supplierCode === code);
    return {
      aan: (() => { const s = findSupplier(code); return s ? magVerkopen(s) : false; })(),
      showroom: (() => { const s = findSupplier(code); return s ? verKijk(s).showroom.map(a => publiekeAuto(a, s)) : []; })(),
      open: l.filter(d => !KLAAR[d.status]).map(dealerDeal),
      afgerond: l.filter(d => KLAAR[d.status]).slice(0, 40).map(dealerDeal),
      // wat het personeel (PDA) vandaag moet doen: geplande proefritten en te leveren auto's
      pda: l.filter(d => d.status === 'ingepland' || d.status === 'getekend').map(dealerDeal)
    };
  }

  return { klantDeal, dealerDeal, mijnDeals, dealerInbox };
};
