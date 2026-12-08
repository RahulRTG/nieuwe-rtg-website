/* Projecteer alleen objecten die de geautoriseerde WerkOS-bron al leverde.
   Geen aanvullende query, opslag of impliciete uitbreiding naar alle taken. */
'use strict';
const { hash } = require('./canon');
const BRONNEN = Object.freeze([
  { blok: 'taken', lijst: 'taken', type: 'werktaak', dossier: 'taak', titel: 'titel' },
  { blok: 'projecten', lijst: 'projecten', type: 'werkproject', dossier: 'project', titel: 'naam' },
  { blok: 'klanten', lijst: 'kansen', type: 'verkoopkans', dossier: 'kans', titel: 'titel' },
  { blok: 'nieuws', lijst: 'berichten', type: 'kennisartikel', dossier: 'kennis', titel: 'titel' }
]);

module.exports = function werkobjecten(view, crypto) {
  if (!view || view.beeld !== 'werkruimte' || !view.werkruimte || !view.werkruimte.code) return [];
  const items = [], gezien = new Set();
  for (const bron of BRONNEN) {
    if (!view.bronContext || view.bronContext[bron.blok] !== 'werkruimte') continue;
    const blok = view.blokken && view.blokken[bron.blok];
    const lijst = blok && blok[bron.lijst];
    if (!Array.isArray(lijst)) continue;
    for (const rij of lijst) {
      if (!rij || typeof rij.id !== 'string' || !rij.id) continue;
      /* De werkruimte is deel van de domeinidentiteit, niet de titel of de
         kijker. Hash vóór normalisatie voorkomt dat bv. A/B en a-b samenvallen. */
      const id = hash(crypto, { workspace: view.werkruimte.code, type: bron.type, id: rij.id });
      if (gezien.has(id)) continue;
      gezien.add(id);
      items.push({ domain: 'work', soort: bron.type, kenmerk: id,
        titel: typeof rij[bron.titel] === 'string' ? rij[bron.titel] : '',
        status: typeof rij.fase === 'string' ? rij.fase : '',
        bron: 'workos.' + bron.blok,
        link: '/apps/werk.html?werkruimte=' + encodeURIComponent(view.werkruimte.code) +
          '#dossier=' + bron.dossier + ':' + encodeURIComponent(rij.id) });
    }
  }
  return items;
};
