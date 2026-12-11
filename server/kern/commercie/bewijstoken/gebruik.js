'use strict';
const bev = require('../bevoegdheid');

// Pure toets van de gevraagde handeling tegen een reeds geverifieerde claim.
// Geen zegel, klok of nonce-opslag: deze module verleent en verbruikt niets.
function keurGebruik(c, g) {
  if (g.capability !== c.capability)
    return { error: 'Dit token is voor ' + c.capability +
      (g.capability ? ' en niet voor ' + g.capability : '; zeg waarvoor het gebruikt wordt') + '.' };

  // Dezelfde scope- en grensregels als een gewone bevoegdheid.
  const bezwaar = bev.past({ scope: c.scope, grenzen: c.grenzen },
    { scope: g.doel, waardeCenten: g.waardeCenten, context: g.context });
  if (bezwaar) return { error: bezwaar, claim: c };

  // De gemunte waarde is een bovengrens, geen richtbedrag.
  if (Number.isFinite(c.waardeCenten) && Math.round(Number(g.waardeCenten) || 0) > c.waardeCenten)
    return { error: 'Dit token is gemunt voor ' + bev.euro(c.waardeCenten) + ' en er wordt ' +
      bev.euro(Math.round(Number(g.waardeCenten) || 0)) + ' mee gevraagd.', claim: c };
  return null;
}

module.exports = { keurGebruik };
