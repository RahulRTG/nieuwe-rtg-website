/* FOUNDATION CONNECT, deel "vergeten": WAT ER GEBEURT MET EEN LID DAT ZIJN GEGEVENS LAAT
   VERWIJDEREN (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   ZIJN HORIZON EN ZIJN LEERDOSSIER GAAN WEG: welke onderwerpen hij aanklikte en wat hij zei te
   hebben geleerd. Dat dossier is alleen voor hemzelf leesbaar (de vierde voorwaarde in
   ./leerdossier.js), dus niemand raakt er iets aan kwijt.

   ZIJN NAKLANK GAAT ERAF, zoals bij terugnemen (./naklank.js): de aantallen worden geteld uit
   wie hem gaf. Een regel die daardoor bij een maker ontstond blijft; daar staat hij niet in. */
'use strict';
const doorgang = require('../vergeten/doorgang');

const rijen = (x) => (x && typeof x === 'object' ? Object.values(x) : []).filter((r) => r && typeof r === 'object');

module.exports = ({ db }) => function connectVergeet(key) {
  const tak = doorgang(db);
  const c = tak('connect');
  if (!c) return;
  for (const kaart of [c.horizon, c.dossier]) if (kaart) delete kaart[key];
  for (const ding of rijen(c.naklank)) for (const gevers of rijen(ding)) delete gevers[key];
};
