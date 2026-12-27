/* RTG Office, deelbestand "vergeten": WAT ER GEBEURT MET EEN LID DAT ZIJN GEGEVENS LAAT
   VERWIJDEREN (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   ZIJN DOCUMENTEN GAAN WEG: zijn brieven, zijn rekenbladen en zijn formulieren met de
   inzendingen, zoals wanneer hij ze zelf verwijdert (./docs.js). Ook wie meelas of meeschreef
   houdt ze niet.

   HET DOCUMENT VAN EEN ANDER BLIJFT, zonder hem: hij is geen lezer of schrijver meer, en in het
   spoor, de versies en de opmerkingen staat niet langer zijn codenaam. Wat hij daar schreef is
   het werk van die ander.

   WAT HIJ IN EEN FORMULIER INVULDE TELT NOG MEE, zoals zijn stem in een poll op De Salon: het
   aantal en de keuzes kloppen, maar niet meer op zijn naam, en wat hij in eigen woorden
   antwoordde is weg. */
'use strict';
const doorgang = require('../vergeten/doorgang');
const { WEG } = require('../../lib/heelnaam');

module.exports = ({ db }) => function officeVergeet(key, codenaam) {
  const tak = doorgang(db);
  const docs = tak('officeDocs') || {}, inzendingen = tak('officeAntwoorden') || {};
  const zonderNaam = (r, velden) => { for (const v of velden) if (r && codenaam && r[v] === codenaam) r[v] = WEG; };

  for (const [id, d] of Object.entries(docs)) {
    if (!d) continue;
    if (d.key === key) { delete docs[id]; delete inzendingen[id]; continue; }
    for (const deel of ['gedeeldMet', 'bewerkers']) if (Array.isArray(d[deel])) d[deel] = d[deel].filter((k) => k !== key);
    zonderNaam(d, ['laatstDoor']);
    for (const deel of ['versies', 'audit', 'uitgaand']) for (const r of d[deel] || []) zonderNaam(r, ['door', 'met']);
    for (const o of d.opmerkingen || []) {
      if (o && o.key === key) o.key = null;
      zonderNaam(o, ['door', 'opgelostDoor', 'actiehouder']);
    }
  }
  for (const rij of Object.values(inzendingen)) {
    const z = rij && rij[key];
    if (!z) continue;
    delete rij[key];
    let n = 1;
    while (rij[WEG + ' ' + n]) n++;
    rij[WEG + ' ' + n] = { ...z, antwoorden: (z.antwoorden || []).map((a) => (typeof a === 'string' ? '' : a)) };
  }
};
