/* CONNECTION OS, deelbestand "vergeten": wat Vonk en Rendez-vous delen van een lid dat zijn
   gegevens laat verwijderen (AVG art. 17). Gevraagd door ./vergeten/eigenladen.js; de twee
   apps ruimen hun eigen profielen en matches zelf op (./vonk/vergeten.js,
   ./rendezvous-vergeten.js).

   ZIJN PROFIELFOTO'S EN ZIJN GESPREKKEN GAAN WEG, met de bestanden erbij: een foto die hij in
   een gesprek stuurde lag nog versleuteld klaar. Het gesprek van een match verdwijnt aan beide
   kanten, want het is alleen te openen zolang er een match is.

   WAT EEN ANDER BIJ RTG MELDDE BLIJFT, zonder hem: het gemelde bericht met de reden is van het
   kantoor.

   De foto's staan in een lijst van ./connection-profile-media.js; er gaan hier alleen rijen uit. */
'use strict';
const doorgang = require('./vergeten/doorgang');

const rijen = (x) => (x && typeof x === 'object' ? Object.values(x).filter((r) => r && typeof r === 'object') : []);

module.exports = ({ db }) => function connectionVergeet(key, codenaam, teWissen) {
  const tak = doorgang(db);
  const verwijst = (paar) => String(paar || '').split('|').includes(key);
  // haal uit een lijst wat van hem is, op zijn plaats; een bestand erbij gaat straks mee weg
  function eruit(lijst, vanHem) {
    if (!Array.isArray(lijst)) return;
    for (let i = lijst.length - 1; i >= 0; i--) {
      if (!lijst[i] || !vanHem(lijst[i])) continue;
      if (lijst[i].ref && teWissen) teWissen.add(lijst[i].ref);
      lijst.splice(i, 1);
    }
  }

  const blokkades = tak('connectionBlocks');
  if (blokkades) delete blokkades[key];
  for (const rij of rijen(blokkades)) delete rij[key];
  eruit(tak('connectionProfileMedia'), (x) => x.owner === key);

  const g = tak('connectionCommunication');
  if (!g) return;
  for (const deel of ['messages', 'media', 'calls']) eruit(g[deel], (x) => verwijst(x.pair));
  for (const [id, c] of Object.entries(g.consent || {})) {
    if (c && (c.actor === key || c.counterpart === key)) delete g.consent[id];
  }
  for (const m of rijen(g.reports)) {
    for (const veld of ['reporter', 'counterpart']) if (m[veld] === key) m[veld] = null;
    if (verwijst(m.scope)) m.scope = null;
  }
};
