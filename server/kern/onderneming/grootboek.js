'use strict';
// Leeszijde van het ondernemingsjournaal. De bewaarde WorkOS-bron bevat ook
// schrijvers; die worden pas met een eigen duurzaamheidscontract aangesloten.
const T = require('../tijdzone'), V = require('./grootboek-vorm');
const B = require('./grootboek-bronnen'), P = require('./grootboek-periode');
module.exports = opties => {
  const { db, band, bankAfschrift, nu = () => new Date() } = opties;
  function grootboekBeeld(o, entiteitId, b = {}) {
    if (!o?.supplierCode || !entiteitId) return V.fout('Verbind eerst de onderneming, entiteit en zaak.', 409);
    // de zaak kan intussen bij een ander horen (./zaakband.js); dan geen boeken
    if (band && !band.zaakVan(o)) return band.weigering(o);
    const gb = V.boek(o, entiteitId);
    if (gb.entiteitId !== entiteitId) return V.fout('Dit grootboek hoort bij een andere entiteit.', 409);
    if (!V.journaalControle(gb)) return V.fout('Het bewaarde journaal is ongeldig; een betrouwbare periodecontrole is niet mogelijk.', 409);
    const vandaag = T.datumIn(nu(), 'UTC'), periode = b.periode ?? vandaag.slice(0, 7);
    if (!V.maand(periode) || periode < '1900-01' || periode > vandaag.slice(0, 7))
      return V.fout('Kies een bestaande boekhoudmaand vanaf 1900.');
    if (V.vanaf(gb) && periode < V.vanaf(gb).slice(0, 7))
      return V.fout('Deze maand ligt vóór de vastgelegde openingsbalans.');
    const offset = b.offset ?? 0, bronOffset = b.bronOffset ?? 0;
    if (![offset, bronOffset].every(n => Number.isSafeInteger(n) && n >= 0))
      return V.fout('Ongeldige positie in het journaal of de bronnenlijst.');
    const einde = T.datumIn(new Date(Date.UTC(Number(periode.slice(0, 4)), Number(periode.slice(5)), 0)), 'UTC');
    const begin = V.vanaf(gb) || periode + '-01';
    if (typeof bankAfschrift !== 'function') return V.fout('De actuele Bank-lezer ontbreekt.', 503);
    const bronBank = bankAfschrift({ entiteitId, van: begin, tot: vandaag });
    const bank = bankAfschrift({ entiteitId, van: periode + '-01', tot: einde });
    const facturen = db.data.facturen, ruimtes = db.data.werkruimtes;
    if (!Array.isArray(facturen) || facturen.some(f => !f || typeof f !== 'object' || Array.isArray(f)) ||
        !ruimtes || typeof ruimtes !== 'object' || Array.isArray(ruimtes) ||
        Object.values(ruimtes).some(w => !w || typeof w !== 'object' || Array.isArray(w) ||
          (w.entiteitId === entiteitId && w.uitgaven != null &&
            (typeof w.uitgaven !== 'object' || Array.isArray(w.uitgaven)))))
      return V.fout('De factuur- of werkruimtebron heeft geen geldige vorm.', 409);
    const bronnen = B.grootboekBronnen({ facturen, werkruimtes: Object.values(ruimtes),
      bank: bronBank, code: o.supplierCode, entiteitId, tot: einde });
    const afsluiting = gb.journaal.findLast(r => r.soort === 'afsluiten' && r.periode === periode);
    const controle = P.periodeControle(gb, bronnen, bank, periode, afsluiting?.opgaven);
    const bron = B.bronControle(gb, bronnen, periode);
    const posten = gb.journaal.filter(r => (r.datum?.slice(0, 7) === periode) || r.periode === periode).slice().reverse();
    const selectie = bron.alle.filter(s => !V.datum(s.datum) || s.datum.slice(0, 7) === periode);
    return { ok: true, entiteitId, ondernemingId: o.id, valuta: 'EUR', vanaf: V.vanaf(gb), periode,
      rekeningen: V.rekeningen(gb), controle, gesloten: V.gesloten(gb, periode),
      afsluiting: afsluiting ? { id: afsluiting.id, at: afsluiting.at, actor: afsluiting.actor, reden: afsluiting.reden,
        opgaven: afsluiting.opgaven, bronGewijzigd: afsluiting.controle.bronVersie !== controle.bronVersie } : null,
      journaal: posten.slice(offset, offset + 50).map(r => ({ ...r, magTegenboeken: false })),
      aantal: posten.length, offset, volgende: offset + 50 < posten.length ? offset + 50 : null,
      bronnen: selectie.slice(bronOffset, bronOffset + 50), bronAantal: selectie.length, bronOffset,
      bronVolgende: bronOffset + 50 < selectie.length ? bronOffset + 50 : null,
      let: 'Lezing van aangesloten EUR-bronnen. Opgaven zijn geen bankbevestiging. Ontbrekende boekstukken, classificaties en externe afschriften vragen afzonderlijk bewijs.' };
  }
  return { ondernemingGrootboekBeeld: grootboekBeeld };
};
