/* Zoeken door het actuele partneraanbod voor de persoonlijke assistent.
   Dit onderdeel toont aanbod en voert geen reservering of betaling uit. */
'use strict';
module.exports = ({ partnerAanbod, eur }) => {
  // "zoek lamsrack" / "waar kan ik sushi eten": door het hele aanbod
  // van alle partners (zaken, menukaarten, diensten en producten)
  async function zoek({ q, klaar }) {
    if (!(/^(zoek|vind)\b/i.test(q) || /\bwaar (kan|vind|koop|eet|drink|huur) ik\b/i.test(q))) return null;
    const term = q.replace(/^(zoek|vind)\b(\s+(een|naar))?/i, '').replace(/\bwaar (kan|vind|koop|eet|drink|huur) ik\b/i, '').replace(/[?.!]/g, ' ').trim().toLowerCase();
    if (term.length < 2) return klaar('Waar zal ik naar zoeken? Zeg bijvoorbeeld: "zoek lamsrack" of "waar kan ik sushi eten".');
    const hits = [];
    for (const s of partnerAanbod()) {
      if (((s.name || '') + ' ' + (s.type || '') + ' ' + (s.city || '')).toLowerCase().includes(term))
        hits.push((s.icon || 'gebouw') + ' ' + s.name + (s.type ? ' (' + s.type + ')' : '') + (s.city ? ' in ' + s.city : ''));
      for (const it of [].concat(s.menu || [], s.services || [], s.products || [])) {
        const naam = it.name || it.naam || '';
        if (!naam.toLowerCase().includes(term)) continue;
        const prijs = Number(it.price != null ? it.price : it.prijs);
        hits.push('· ' + naam + (Number.isFinite(prijs) ? ' voor ' + eur(Math.round(prijs * 100)) : '') + ' bij ' + s.name);
      }
      if (hits.length >= 8) break;
    }
    if (!hits.length) return klaar('Ik vond niets over "' + term + '" in het aanbod. Probeer een ander woord, of vraag het de zaak via de gastchat.');
    return klaar('Dit vond ik voor u: ' + hits.slice(0, 6).join(' | ') + '. Zal ik iets reserveren of regelen? Zeg het maar.');
  }

  return { zoek };
};
