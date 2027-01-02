/* HOE LANG WACHT DE POORTWACHTER VOOR HIJ EEN SERVER OPNIEUW START?

   Een server die draaide en omvalt, moet snel terug: twee seconden. Een server die
   de start zelf niet haalt (de productiekeuring weigert, de schijf is vol) haalt hem
   de volgende keer ook niet. Elke twee seconden opnieuw gaf drie servers die nacht en
   dag dezelfde fouten schreven, tot het log de schijf vulde. Die wacht dus telkens
   dubbel zo lang, tot een minuut. Zodra hij gezond is geweest, begint hij weer op
   twee seconden. */
'use strict';
const SNEL_MS = 2000;
const TRAAG_MS = 60000;

/* `gezondGeweest`: haalde dit proces tussen start en einde een gezonde hartslag? */
function herstartNa(server, gezondGeweest) {
  server.mislukteStarts = gezondGeweest ? 0 : (server.mislukteStarts || 0) + 1;
  return Math.min(TRAAG_MS, SNEL_MS * 2 ** Math.max(0, server.mislukteStarts - 1));
}

module.exports = { herstartNa, SNEL_MS, TRAAG_MS };
