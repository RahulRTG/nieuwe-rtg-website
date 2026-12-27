/* Berichten (deelmodule): VERGETEN (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   Welke gesprekken hij vastzette, dempte of wegzette gaat weg. Bij een ander verdwijnt de vlag
   op het gesprek met hem: die draagt zijn sleutel, en het gesprek zelf is er niet meer. */
'use strict';
const doorgang = require('../vergeten/doorgang');
module.exports = ({ db }) => function vlaggenVergeet(key, codenaam) {
  const tak = doorgang(db);
  const vlaggen = tak('berichtVlaggen');
  if (!vlaggen) return;
  delete vlaggen[key];
  // een gesprek zonder sleutel heet naar de codenaam (routes/member/berichten.js)
  for (const rij of Object.values(vlaggen)) for (const wie of [key, codenaam]) if (rij && wie) delete rij['dm:' + wie];
};
