/* EEN GEDEELDE REKENING, ALS EEN VAN HEN WEGGAAT (AVG art. 17), gevraagd door
   ../../vergeten/eigenladen.js.

   Wie betaalde stuurt zijn vrienden een verzoek voor hun deel (./spaarpot.js).

   GAAT DE BETALER WEG, dan vervalt elk verzoek dat nog openstond: er is niemand meer om aan
   te betalen. Wie al betaalde houdt zijn regel, zonder de naam van de betaler. Blijft er
   niemand over, dan gaat de rekening weg.

   GAAT EEN VAN DE VRIENDEN WEG, dan blijven zijn bedrag en of hij betaalde staan, want die
   zijn van de betaler. Van wie dat deel was niet. */
'use strict';
const doorgang = require('../../vergeten/doorgang');
const { WEG } = require('../../../lib/heelnaam');

module.exports = ({ db }) => function splitsenVergeet(key) {
  const rekeningen = doorgang(db)('splitsen');
  for (let n = key && Array.isArray(rekeningen) ? rekeningen.length - 1 : -1; n >= 0; n--) {
    const s = rekeningen[n], delen = (s && Array.isArray(s.delen) ? s.delen : []).filter(Boolean);
    for (const d of delen) if (d.key === key) d.key = null;
    if (!s || s.van !== key) continue;
    s.delen = delen.filter((d) => d.paid);
    if (s.delen.some((d) => d.key)) Object.assign(s, { van: null, vanCodenaam: WEG });
    else rekeningen.splice(n, 1);
  }
};
