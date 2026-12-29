/* EEN REIS VAN EEN ANDER REISBUREAU ALS VERKOOP VIA RTG (PRIJZEN.md par. 9.3.6).

   Een reisbureau dat via RTG een reis verkoopt en laat betalen, betaalt commissie
   over zijn EIGEN DEEL: de verkoopprijs min wat het aan leveranciers verschuldigd is.
   Dat leveranciersbedrag is geen losse bewering: elke leverancier ziet het op zijn
   opdracht en bevestigt die. Levert het bureau een onderdeel zelf, dan is het hele
   onderdeel eigen deel; anders kon een bureau zichzelf als leverancier invullen en
   op nul uitkomen.

   RTG'S EIGEN REIZEN HOREN HIER NIET. Die hebben geen zaakcode als verkoper, en RTG
   rekent zichzelf geen commissie. Ook de leverancier in een reis betaalt hier niets:
   hij verkoopt aan het bureau en niet aan het lid.

   DE STAND WOONT BIJ DE VERKOOPAFSPRAAK en niet op het reiscontract. Dat contract is
   versievast en van de reisketen; deze laag leest het alleen. */
'use strict';

const eigenDeelVan = (p, verkoperCode) =>
  p.supplierCode === verkoperCode ? p.centen : p.centen - p.verschuldigdCenten;

/* Een reiscontract in de vorm die de commissierekening kent. Alleen lezen.
   null = er is nog niets verkocht, of RTG is zelf de verkoper. */
function alsVerkoop(a) {
  const k = a && a.keten, code = k && k.verkoper && k.verkoper.supplierCode;
  if (!code || !k.akkoord || !k.offerte || k.akkoord.offerteHash !== k.offerte.hash) return null;
  const betaald = !!k.betaling && k.betaling.status === 'betaald';
  return { ref: a.ref, titel: a.titel, supplierCode: code, at: k.akkoord.at, customerTier: k.akkoord.koperPas || null,
    paid: betaald, paidAt: betaald ? k.betaling.at : null, status: a.status, refunded: false,
    price: k.offerte.totaalCenten / 100,
    delen: k.offerte.onderdelen.map(p => ({ centen: eigenDeelVan(p, code), btwGebied: p.btwGebied || null })) };
}

/* `aanvragen` geeft de ketenrijen, `afspraken` bewaart de stand per reis. */
module.exports = ({ aanvragen, afspraken }) => {
  function metStand(v) {
    const veld = naam => ({ enumerable: true,
      get: () => (afspraken.reisstand(v.supplierCode, v.ref) || {})[naam],
      set: waarde => { afspraken.zetReisstand(v.supplierCode, v.ref, { [naam]: waarde }); } });
    return Object.defineProperties(v, { verkoopcommissie: veld('verkoopcommissie'), koperBesluit: veld('koperBesluit') });
  }
  const reisverkopenVia = code => (afspraken.afspraakVan(code) ? aanvragen() : [])
    .filter(a => a.keten.verkoper && a.keten.verkoper.supplierCode === code)
    .map(alsVerkoop).filter(Boolean).map(v => ({ soort: 'reis', v: metStand(v) }));
  return { reisverkopenVia };
};
module.exports.alsVerkoop = alsVerkoop;
