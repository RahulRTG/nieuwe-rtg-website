/* EEN RIT DIE MET RTG PAY IS BETAALD EN TERUGGING, in de vorm die de creditnota kent
   (../commercie/verkoopcredit.js). De factuur ontstond bij de betaling (./ritgeld.js). Alleen
   lezen; de stand van de creditnota komt op de rit zelf te staan. */
'use strict';
const teruggeefRitten = rijen => (rijen || []).filter(o => o && o.ritTerug).map(o => ({ ref: o.ref, supplierCode: o.vervoerder,
  refunded: true, refundedAt: o.ritTerug.at, payTerugCenten: o.ritTerug.centen,
  get creditnota() { return o.ritTerug.creditnota; }, set creditnota(x) { o.ritTerug.creditnota = x; } }));

module.exports = { teruggeefRitten };
