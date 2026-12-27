/* ============================================================================
   DE RESEARCH-AFDELING VAN EEN ZAAK (MARKETING.md par. 6.3 en 6.6a).

   Twee lezingen; er wordt niets bewaard en niets op de balie gelegd.

   MARKET NOTES EN COMPETITOR WATCH. Wat de eigen data van RTG over de markt
   van deze zaak zegt: kern/onderneming/kans.js voor het genre en de plaats van
   de zaak. Concurrenten zijn een AANTAL RTG-zaken van hetzelfde soort op
   dezelfde plek, nooit een naam: met naam volgen ligt te dicht bij profileren
   van andere zaken. Een bron zonder gegevens staat er als niet gemeten, en
   onder twee gemeten bronnen komt er geen cijfer (de regels van kans.js).

   MEETING BRIEFS. Voor elke klus die de komende zeven dagen in de agenda staat,
   wat de zaak ZELF van die klant heeft -- de lezing van de Call Prep
   (./pipeline.js belvoorbereiding). Alleen eigen gegevens, op codenaam; niets
   uit De Salon en niets van andere zaken (besluit van 20 december). */
'use strict';
const { nu: klokNu } = require('../../lib/klok');
const tijdzone = require('../tijdzone');

module.exports = ({ pipeline, bron }) => {
  function markt(code) {
    const r = bron && typeof bron.markt === 'function' ? bron.markt(code) : null;
    if (!r || r.error) return { ok: true, gemeten: false, reden: (r && r.error) || 'De marktgegevens van RTG zijn niet beschikbaar.' };
    return { ok: true, gemeten: true, verkenning: r,
      grens: 'Concurrenten zijn een aantal RTG-zaken van hetzelfde soort in uw plaats, nooit namen.' };
  }
  function briefs(code, nuMs) {
    const nu = Number.isFinite(nuMs) ? nuMs : klokNu();
    const klussen = (bron && typeof bron.klussen === 'function' ? bron.klussen(code, nu) : null) || [];
    /* De dag bij de zaak: in Kyoto is het al morgen als het hier avond is. */
    const vandaag = tijdzone.datumIn(new Date(nu), (bron && bron.zone && bron.zone(code)) || undefined);
    const tot = tijdzone.plusDagen(vandaag, 7);
    const komend = klussen.filter((k) => k.stadium === 'ingepland' && k.wanneer && k.wanneer >= vandaag && k.wanneer <= tot)
      .sort((a, b) => String(a.wanneer).localeCompare(String(b.wanneer))).slice(0, 20);
    return { ok: true, briefs: komend.map((k) => ({ wanneer: k.wanneer, klant: k.klant, klus: k.omschrijving,
      voorbereiding: pipeline.belvoorbereiding(code, k.klant, nu) })),
    grens: 'Alleen wat uw zaak zelf van deze klanten heeft. Er wordt niets bewaard.' };
  }
  return { markt, briefs };
};
