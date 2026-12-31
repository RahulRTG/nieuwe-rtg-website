/* RTG Thuis, deelbestand "annuleren": WAT EEN GAST TERUGKRIJGT als zijn verblijf vervalt, naar
   het beleid van het huis. Een huis dat er niet meer is rekent als 'flex'. Is er via RTG
   betaald, dan boekt ./geld.js dit percentage echt terug; anders is het een afspraak
   tussen gast en verhuurder.

   Twee wegen komen hier uit, met dezelfde regel: het lid annuleert zelf (./verblijf.js), en
   het lid laat zijn gegevens verwijderen (./vergeten.js). */
'use strict';
const huisklok = require('../../lib/klok').nu;
const OPEN = 'wacht-op-betaling'; // aangenomen, nog niet betaald
const nogOpen = (b) => ['aangevraagd', OPEN, 'bevestigd'].includes(b.status);

function terugPctVoor(b, beleid) {
  const dagenVooraf = Math.floor((new Date(b.van) - huisklok()) / 86400000);
  if (b.status === 'aangevraagd' || b.status === OPEN) return 100;
  if (beleid === 'flex') return dagenVooraf >= 1 ? 100 : 50;
  if (beleid === 'gemiddeld') return dagenVooraf >= 5 ? 100 : 50;
  return dagenVooraf >= 7 ? 50 : 0;
}
const beleidVan = (huis) => (huis ? huis.annulering : 'flex');

/* Laat dit verblijf vervallen en zeg naar welk beleid. `pct`: wat al is terugbetaald. */
function laatVervallen(b, huis, pct) {
  const beleid = beleidVan(huis);
  b.terugPct = pct == null ? terugPctVoor(b, beleid) : pct;
  b.status = 'geannuleerd';
  return beleid;
}

module.exports = { OPEN, nogOpen, terugPctVoor, beleidVan, laatVervallen };
