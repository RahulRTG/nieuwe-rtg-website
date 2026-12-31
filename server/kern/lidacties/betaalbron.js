/* Waar een betaling over ging (deel van ./afrekenen.js): de afdruk van de rij toen het geld
   bewoog, of het nu nog dezelfde verkoop is, en hoe een bedrag over de rijen valt. */
'use strict';

function bron(o, soort) {
  return JSON.stringify([o.ref, o.customerKey || o.customerTier, o.supplierCode,
    soort === 'rit' ? o.quote : soort === 'boeking' ? o.price : o.total, !!o.paid, o.status || null, !!o.refunded,
    o.paidAt || null, o.payBetaaldCenten ?? null, o.payBijgelegdCenten ?? null,
    o.fooi || 0, o.puntenKorting || 0, o.regieKorting || 0,
    ...(soort === 'boeking' ? [o.wanneer, o.service, o.betaalClaim] : [])]);
}
/* Is dit nog dezelfde verkoop als toen het geld bewoog? De stand telt niet mee: dat de keuken
   intussen begon of de chauffeur vertrok, maakt een betaling niet ongeldig. Een gestopte rij is
   al eerder geweigerd. Een boeking heeft haar eigen claim en blijft op de letter gelijk. */
function zelfdeBron(o, soort, vast) {
  const nu = bron(o, soort);
  if (soort === 'boeking' || nu === vast) return nu === vast;
  let was; try { was = JSON.parse(vast); } catch { return false; }
  if (!Array.isArray(was)) return false;
  const is = JSON.parse(nu); is[5] = was[5];
  return JSON.stringify(is) === JSON.stringify(was);
}
function verdeel(totaal, gewichten) {
  const som = gewichten.reduce((n, g) => n + g, 0);
  if (!som) return gewichten.map(() => 0);
  const ruw = gewichten.map(g => totaal * g / som), heel = ruw.map(Math.floor);
  const orde = ruw.map((x, i) => ({ i, r: x - heel[i] })).sort((a, b) => b.r - a.r);
  let rest = totaal - heel.reduce((n, x) => n + x, 0);
  for (const { i } of orde) if (rest-- > 0) heel[i]++;
  return heel;
}

module.exports = { bron, zelfdeBron, verdeel };
