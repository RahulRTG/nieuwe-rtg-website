/* RTG Pulse, deelbestand "vergeten": WAT ER GEBEURT MET EEN LID DAT ZIJN GEGEVENS LAAT
   VERWIJDEREN (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   ZIJN BERICHTEN GAAN WEG, met hun eerdere versies en de reacties eronder. Zij bleven in de
   feed van iedereen staan, onder zijn codenaam. Dezelfde keuze als bij zijn posts op De Salon
   (../vergeten/eigen.js), en ook hier dezelfde grens: wat hij onder het bericht van een ander
   schreef blijft in dat gesprek staan, zonder zijn naam (../vergeten/anoniem.js). */
'use strict';
const doorgang = require('../vergeten/doorgang');
const { WEG } = require('../../lib/heelnaam');

const kaart = (x) => (x && typeof x === 'object' ? x : {});

module.exports = ({ db }) => function pulseVergeet(key) {
  const tak = doorgang(db);
  const p = tak('pulse');
  if (!p) return;
  if (Array.isArray(p.posts)) p.posts = p.posts.filter((x) => !x || x.key !== key);
  for (const x of p.posts || []) {
    if (!x) continue;
    delete kaart(x.likes)[key];
    delete kaart(x.melders)[key];
    for (const r of x.reacties || []) if (r && r.key === key) { r.key = null; r.codenaam = WEG; }
  }
  for (const deel of ['volgt', 'laatstePost', 'bewaard']) delete kaart(p[deel])[key];
  for (const v of Object.values(kaart(p.volgt))) delete kaart(v)[key];
};
