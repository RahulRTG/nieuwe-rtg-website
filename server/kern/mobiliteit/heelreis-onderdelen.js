/* Van een gekozen plan naar losse onderdelen, in de volgorde van vastleggen.
   Elk bedrag draagt zijn `bron`. Eerst is dat waar het plan mee rekende: de
   verkoop van de vlucht, het tarief of de lijn. Zodra een onderdeel vastligt,
   wijst hij naar de order, de rit of het kaartje zelf (./heelreis-stappen).
   Beide komen van de server en nooit uit het verzoek. */
'use strict';

const { PER_WAGEN } = require('./heelreis-plan');

function onderdelenVan(plan, delen) {
  const uit = [{ id: 'vlucht', soort: 'vlucht', stand: 'open', perStuk: plan.vlucht.prijs, bron: plan.vlucht.bron, kenmerk: plan.vlucht.kenmerk, titel: plan.vlucht.nummer + ' naar ' + plan.vlucht.bestemming }];
  const punten = {}, kaartjes = [], zelf = [];
  for (const o of delen) for (const e of o.etappes) {
    const basis = { kant: e.kant, anker: e.anker || null, wissel: e.wissel || null, landing: e.landing || null, van: e.van, naar: e.naar, vertrekAt: e.vertrekAt, minuten: e.minuten };
    if (e.wijze === 'taxi') for (let i = 1; i <= e.aantal; i++) {
      const d = Object.assign({ id: e.id + '-t' + i, soort: 'taxi', stand: 'open', titel: 'Taxi', prijs: e.perStuk, bron: e.bron,
        reizigers: Math.min(PER_WAGEN, plan.aantal - (i - 1) * PER_WAGEN) }, basis);
      punten[d.id] = e.punten; uit.push(d);
    } else if (e.wijze === 'ov' && e.vooraf) for (let i = 1; i <= e.aantal; i++)
      kaartjes.push(Object.assign({ id: e.id + '-k' + i, soort: 'kaartje', stand: 'open', titel: e.lijn, vervoerder: e.vervoerder,
        lijnId: e.lijnId, halteVan: e.punten.van.id, halteNaar: e.punten.naar.id, prijs: e.perStuk, bron: e.bron }, basis));
    else zelf.push(Object.assign({ id: e.id, soort: 'zelf', stand: 'zelf', titel: e.wijze === 'ov' ? e.lijn : 'Lopen',
      prijs: e.wijze === 'ov' ? e.perStuk * e.aantal : 0, bron: e.bron, doe: e.wijze === 'ov' ? 'Check zelf in; u betaalt onderweg.' : '' }, basis));
  }
  return { onderdelen: uit.concat(kaartjes, zelf), punten };
}

module.exports = { onderdelenVan };
