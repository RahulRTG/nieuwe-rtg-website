/* Afgeleide uitgavestand en leesbeelden. De bestaande regelpoort blijft de
   autoriteit voor goedkeuring; deze laag bewaart of betaalt niets. */
'use strict';
const { bankstand } = require('./uitgave-teruggekomen');
module.exports = ({ regelStand, betaalwijze, tekenwijze, zaakLeest, entiteitKeuze, euro, bankUitkomst }) => {
  function standVan(w, u) {
    const s = regelStand(w, 'uitgave', u);
    const bank = bankstand(u, bankUitkomst);
    const stand = bank ? bank.stand : u.betaald ? 'betaald' : s.mag ? 'goedgekeurd' : 'wacht op goedkeuring';
    return { stand, ontbreekt: s.ontbreekt, eist: s.eist, bank };
  }
  const toon = (w, u) => Object.assign({ id: u.id, omschrijving: u.omschrijving, begunstigde: u.begunstigde,
    factuur: u.factuur, contractId: u.contractId || null, projectId: u.projectId || null, leveranciersTaakId: u.leveranciersTaakId || null, iban: u.iban || null, bedrag: euro(u.waardeCenten), afdeling: u.afdeling, land: u.land,
    door: u.door.naam, at: u.at, betaald: u.betaald || null, betaalGestart: u.betaalGestart || null,
    eerdereBetalingen: (u.eerdereBetalingen || []).map(b => ({ kenmerk: b.kenmerk, at: b.at, heropend: b.heropend })),
    goedkeuringen: (u.goedkeuringen || []).filter(k => !k.vervallen).map(k => ({ naam: k.naam, recht: k.recht, at: k.at })) },
  standVan(w, u));
  /* `g.l` is wie dit leest: het IBAN van de entiteit ziet alleen haar eigenaar. */
  function lijst(g) {
    const w = g.w;
    const rijen = Object.values(w.uitgaven || {}).map(u => toon(w, u)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    return { ok: true, aantal: rijen.length, uitgaven: rijen, betaalwijze: betaalwijze(w, g.l), tekenwijze: tekenwijze(w), zaakLeest: zaakLeest(w), entiteit: entiteitKeuze(g),
      let: 'De stand is berekend uit de goedkeuringen en de betaalnotitie; niemand zet hem met de hand.' };
  }
  const start = w => ({ wachtOpGoedkeuring: Object.values(w.uitgaven || {})
    .filter(u => standVan(w, u).stand === 'wacht op goedkeuring').length });
  return { standVan, toon, lijst, start };
};
