/* NOTITIES & TAKEN EN "VERWIJDER MIJN GEGEVENS" (AVG art. 17), gevraagd door
   ./vergeten/eigenladen.js.

   Zijn eigen bord gaat weg, ook de lijst die hij deelde: alleen de eigenaar gooit een lijst
   weg, en dan is hij bij iedereen weg (./notities.js `weg`). Van een lijst van een ander gaat
   hij zelf af; die lijst blijft. De herinnering erbij staat in zijn agenda en gaat daar mee
   (./agenda-vergeten.js). */
'use strict';
module.exports = ({ db }) => function notitiesVergeet(key) {
  const borden = require('./notities-opslag')({ db }).kijk('notities');
  delete borden['lid:' + key];
  for (const bord of Object.values(borden)) for (const n of Array.isArray(bord) ? bord : [])
    if (n && Array.isArray(n.gedeeldMet) && n.gedeeldMet.includes(key)) n.gedeeldMet = n.gedeeldMet.filter((k) => k !== key);
};
