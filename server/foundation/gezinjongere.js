/* RTFoundation (deelmodule): bij welk gezin hoort een jongere van 16 of 17 met een eigen account,
   en welke ouder beslist er? Voor de toestemming bij vrijwilligerswerk (kern/rtfos/vrijwilligerouder.js).
   Alleen een kind-profiel met EXACT dezelfde geboortedatum en voornaam telt, in een gezin dat aan het
   account van een ouder hangt. Twijfel is geen antwoord: twee treffers is er geen. */
'use strict';
const glad = v => String(v || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const { leeftijdVan } = require('../lib/leeftijd');

module.exports = ({ G, eigenVeld, gezinscode }) => {
  const ouderVan = g => (g && g.eigenaar && g.eigenaar.userId != null && g.eigenaar.via !== 'zelfstandig' ? 'user-' + g.eigenaar.userId : null);
  function zoek({ naam, kenmerk, geboren }) {
    const ruw = String(kenmerk || '').trim(), code = (gezinscode && gezinscode.vind(ruw)) || ruw.toUpperCase(), raak = [];
    if (!geboren || !glad(naam) || !glad(ruw)) return null;
    for (const g of Object.values(G())) {
      if (!ouderVan(g) || !(g.code === code || glad(g.eigenaar.codenaam) === glad(ruw))) continue;
      for (const p of Object.values(g.profielen || {}))
        if (p && p.rol === 'kind' && !p.account && p.geboren === geboren && glad(p.naam) === glad(naam)) raak.push({ ouder: ouderVan(g), code: g.code, profielId: p.id });
    }
    return raak.length === 1 ? raak[0] : null;
  }
  const profiel = o => { const g = eigenVeld(G(), String(o.code || '')); return g && o.key && ouderVan(g) === o.key ? eigenVeld(g.profielen, String(o.profielId || '')) || null : null; };
  /* Haalt de ouder de datum van het profiel, dan telt de laatste die er stond (./gezinachttien-bewaak.js).
     Zijn het er meer, dan de jongste: bij twijfel de strengere. */
  const laatsteDatum = p => (p ? p.geboren || [...(p.geborenWas || [])].sort().pop() : null);
  return { zoek, bestaat: o => !!profiel(o), naam: o => (profiel(o) || {}).naam || null, leeftijd: o => leeftijdVan(laatsteDatum(profiel(o))) };
};
