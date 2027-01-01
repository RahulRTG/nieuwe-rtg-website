/* WAT KOST DEZE VERKOOP? Alleen lezen en rekenen; geen geld en geen opslag.

   De afspraak zegt wie de verkoper op dat moment was, de matrix geeft het percentage
   en hier komt de grondslag erbij. Bij een bestelling, rit of boeking is dat de
   verkoopwaarde zonder btw. Bij een reis van een ander reisbureau is dat zijn eigen
   deel (./reisverkopen.js).

   WAT WIJ NIET WETEN, GOKKEN WIJ NIET. Is de pas, het abonnement of de btw onbekend,
   dan wordt het `uit-te-zoeken` met de reden erbij. */
'use strict';
const { naarCenten } = require('../geld/eenheid');
const matrix = require('./commissiematrix');

const TOTAAL = { bestelling: 'total', rit: 'quote', boeking: 'price', verblijf: 'price', reis: 'price' };

module.exports = ({ afspraken, zaakMet, btwTarief }) => {
  function verkoopregels(soort, v) {
    const zaak = zaakMet(v.supplierCode), op = v.paidAt || v.at;
    if (!zaak) return [];
    /* Het deel van een reis buiten de EU is niet met btw belast; binnen de EU geldt het
       gewone tarief van het land van het bureau. Het bureau geeft dat per onderdeel op. */
    if (soort === 'reis') return v.delen.map(d => ({ euro: d.centen / 100,
      tarief: d.btwGebied === 'buiten-eu' ? 0 : d.btwGebied === 'eu' ? btwTarief(zaak, soort, null, op) : NaN }));
    if (soort !== 'bestelling')
      return [{ euro: Number(v[TOTAAL[soort]]) || 0, tarief: btwTarief(zaak, soort, null, op) }];
    return (v.items || []).map(r => ({ euro: Math.round((r.price || 0) * (r.qty || 1) * 100) / 100,
      tarief: btwTarief(zaak, soort, r, op) }));
  }

  /* Wat kost deze verkoop? Leest alleen. null = er geldt geen commissieafspraak. */
  return function beoordeelVerkoop(soort, v) {
    const regime = afspraken.opMoment(v.supplierCode, v.at);
    if (!regime) return null;
    const koper = v.koperOnbekend ? (v.koperBesluit || null) : (matrix.koperVanVerkoop(v) || v.koperBesluit || null);
    const regels = verkoopregels(soort, v), pct = matrix.pctVoor(regime.verkoper, koper);
    const som = regels.reduce((s, r) => s + (naarCenten(r.euro) || 0), 0);
    const basis = { versie: regime.versie, verkoper: regime.verkoper, koper, pct,
      ...(soort === 'reis' ? { verkoopCenten: naarCenten(v.price) || 0, eigenDeelCenten: som } : { verkoopCenten: som }) };
    if (pct == null) return { ...basis, status: 'uit-te-zoeken',
      reden: koper ? 'Het abonnement van de zaak was op dat moment niet vastgelegd.'
        : v.zakelijk ? 'Het abonnement van het bedrijf dat kocht, was op dat moment niet vastgelegd.' : 'De pas van de koper was op dat moment niet te bevestigen.' };
    if (!regels.length || regels.some(r => !Number.isFinite(r.tarief)))
      return { ...basis, status: 'uit-te-zoeken', reden: soort === 'reis'
        ? 'Bij een onderdeel van deze reis staat niet of het binnen of buiten de EU is.' : 'Het btw-tarief van deze verkoop is niet bekend.' };
    const grondslagCenten = matrix.grondslag(regels);
    const uit = matrix.bereken(grondslagCenten, pct, regime.btwProfiel);
    if (!uit) return { ...basis, grondslagCenten, status: 'uit-te-zoeken',
      reden: 'De btw op de dienst van RTG aan deze zaak is nog niet vastgesteld.' };
    return { ...basis, grondslagCenten, btwProfiel: regime.btwProfiel, ...uit,
      status: uit.inhoudingCenten ? 'open' : 'geen' };
  };
};
module.exports.TOTAAL = TOTAAL;
