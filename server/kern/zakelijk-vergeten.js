/* RTG ZAKELIJK EN "VERWIJDER MIJN GEGEVENS" (AVG art. 17), gevraagd door
   ./vergeten/eigenladen.js. De routes staan in routes/zakelijk.js.

   Een zakelijk profiel draagt de naam die het lid zelf koos, en dat is meestal zijn echte:
   met zijn vak, zijn plaats en zijn ervaring stond hij na het verwijderen nog in de gids.

   WEG: zijn profiel, zijn berichten en zijn oproepen op het kansenbord. DE PERSOON ERUIT:
   zijn reactie onder het bericht of de oproep van een ander; die draad is van die ander.
   Zijn duim en zijn aanbeveling van een vaardigheid tellen niet meer mee. */
'use strict';
const doorgang = require('./vergeten/doorgang');
const { WEG } = require('../lib/heelnaam');
const lijst = (v) => (Array.isArray(v) ? v : []);

module.exports = ({ db }) => function zakelijkVergeet(key) {
  const tak = doorgang(db);
  const z = tak('zakelijk');
  if (!z) return;
  if (z.profielen) delete z.profielen[key];
  for (const deel of ['posts', 'kansen']) {
    if (!Array.isArray(z[deel])) continue;
    z[deel] = z[deel].filter((r) => !r || r.key !== key);
    for (const r of z[deel]) {
      if (r && lijst(r.likes).includes(key)) r.likes = r.likes.filter((k) => k !== key);
      for (const a of lijst(r && r.reacties)) if (a && a.key === key) {
        a.key = null; a.naam = WEG;
        if ('kop' in a) a.kop = '';
      }
    }
  }
  for (const p of Object.values(z.profielen || {}))
    for (const [v, wie] of Object.entries((p && p.aanbevelingen) || {}))
      if (lijst(wie).includes(key)) p.aanbevelingen[v] = wie.filter((k) => k !== key);
};
