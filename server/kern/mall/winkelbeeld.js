/* RTG Mall, deelbestand "winkelbeeld": wat de koper en de verkoper van een bestelling
   te zien krijgen. Los van ./winkelorders.js (de stappen) en ./winkelbetaling.js (het
   geld); hier wordt niets bewaard. */
'use strict';
const { ONZEKER, DOOD, OPEN } = require('./winkelbetaling');

const LABEL = { 'wacht-op-betaling': 'Nog niet betaald', nieuw: 'Wacht op de verkoper', aanvaard: 'Aangenomen', klaar: 'Staat klaar',
  afgerond: 'Afgerond', geweigerd: 'Niet geleverd', geannuleerd: 'Geannuleerd', vervallen: 'Vervallen' };
const STAPPEN = { __proto__: null,
  aanvaard: { van: ['nieuw'], naar: 'aanvaard' },
  klaar: { van: ['aanvaard'], naar: 'klaar' },
  afrond: { van: ['klaar'], naar: 'afgerond' },
  // ook na het aannemen: mislukte oogst, of een bestelling die niemand ophaalt
  weiger: { van: ['nieuw', 'aanvaard', 'klaar'], naar: 'geweigerd', reden: true }
};

// wat het lid betaalde of moet betalen; null bij een oude bestelling buiten RTG Pay om
const centenVan = o => (o.betaling ? o.betaling.centen : o.teBetalen ? o.teBetalen.centen : null);
function geldzin(o) {
  const terug = (o.terugbetaald || o.retour || {}).centen;
  if (terug) return 'Het geld staat weer op uw RTG Pay.';
  if (o.betaling) return DOOD.includes(o.status) ? 'Uw geld komt terug op uw RTG Pay.' : 'Betaald via RTG Pay.';
  if (o.status === OPEN) return o.poging ? 'Uw betaling is nog niet bevestigd. Probeer het opnieuw; u betaalt nooit dubbel.' : 'Nog niet betaald. Zonder betaling vervalt de bestelling na een uur.';
  if (o.poging) return ONZEKER;
  return o.teBetalen ? 'Er is niets afgeschreven.' : 'Afrekenen doet u bij de verkoper.';
}
function koperBeeld(o) {
  return { id: o.id, koopbaarId: o.leverancier ? 'oogst:' + o.leverancier + ':' + o.product : 'eigen:' + o.product, bron: o.leverancier ? 'boerderij' : 'eigen-merk', product: o.productNaam, aantal: o.aantal, prijs: o.prijs,
    verkoper: o.leverancierNaam || 'RTG Maison', leverancier: o.leverancier || null, status: o.status, statusLabel: LABEL[o.status] || o.status,
    reden: o.reden || null, note: o.note || '', at: o.at, verloop: (o.verloop || []).map(v => ({ status: v.status, at: v.at })),
    kanAnnuleren: ['nieuw', 'aanvaard', OPEN].includes(o.status), kanBetalen: o.status === OPEN, totaalCenten: centenVan(o),
    betaald: o.betaling ? !(o.terugbetaald || o.retour) : o.teBetalen && !o.poging ? false : null, afrekenen: geldzin(o) };
}
// wat de verkoper ziet: de codenaam, nooit de lidsleutel
function verkoperBeeld(o) {
  return { id: o.id, product: o.productNaam, aantal: o.aantal, prijs: o.prijs, leverancier: o.leverancier || null, codenaam: o.codenaam || 'Lid', note: o.note || '',
    status: o.status, statusLabel: LABEL[o.status] || o.status, reden: o.reden || null, at: o.at, totaalCenten: centenVan(o),
    betaald: !!o.betaling, terugbetaald: !!(o.terugbetaald || o.retour),
    acties: Object.keys(STAPPEN).filter(a => STAPPEN[a].van.includes(o.status)) };
}
const antwoord = o => ({ id: o.id, product: o.productNaam, aantal: o.aantal, prijs: o.prijs, leverancier: o.leverancier || null, status: o.status,
  betaald: !!o.betaling, totaalCenten: centenVan(o) });
module.exports = { LABEL, STAPPEN, koperBeeld, verkoperBeeld, antwoord };
