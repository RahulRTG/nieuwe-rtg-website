/* RTG Thuis, deelbestand "annuleren": WAT EEN GAST TERUGKRIJGT als zijn verblijf vervalt, naar
   het beleid van het huis. terugPct is registratief: er is nog niets afgeschreven. Een huis dat
   er niet meer is rekent als 'flex'.

   Twee wegen komen hier uit, met dezelfde regel: het lid annuleert zelf (./boeken.js), en het
   lid laat zijn gegevens verwijderen (./vergeten.js). */
'use strict';
const nogOpen = (b) => ['aangevraagd', 'bevestigd'].includes(b.status);

function terugPctVoor(b, beleid) {
  const dagenVooraf = Math.floor((new Date(b.van) - Date.now()) / 86400000);
  if (b.status === 'aangevraagd') return 100;
  if (beleid === 'flex') return dagenVooraf >= 1 ? 100 : 50;
  if (beleid === 'gemiddeld') return dagenVooraf >= 5 ? 100 : 50;
  return dagenVooraf >= 7 ? 50 : 0;
}

/* Laat dit verblijf vervallen en zeg naar welk beleid. */
function laatVervallen(b, huis) {
  const beleid = huis ? huis.annulering : 'flex';
  b.terugPct = terugPctVoor(b, beleid);
  b.status = 'geannuleerd';
  return beleid;
}

module.exports = { nogOpen, laatVervallen };
