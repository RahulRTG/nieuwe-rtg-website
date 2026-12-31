/* Dezelfde opslag en bewaartermijn als de lobby; lezen start of beeindigt geen partij. */
'use strict';
const { vervallen } = require('./opruimen');
module.exports = ({ S, SOORTEN, klok }, mij, opties) => {
  const nu = Date.now(), soorten = Array.isArray(opties.soorten) ? opties.soorten : null;
  const lijst = Object.values(S.lees({ strikt: true }).potjes)
    .filter(p => ['wacht', 'bezig'].includes(p.status) &&
      (p.spelers.includes(mij) || p.status === 'wacht' && p.uitgenodigd.includes(mij)) &&
      (!soorten || soorten.includes(p.soort)) && !vervallen(p, nu, klok.vervalMs))
    .sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 4);
  return { potjes: lijst.map(p => ({ naam: SOORTEN[p.soort],
    status: !p.spelers.includes(mij) ? 'uitgenodigd' : p.status })),
    uitleg: 'Uw opgeslagen partijen en uitnodigingen. Open het spel voor de actuele beurt en klok; dit overzicht accepteert of beslist niets.' };
};
