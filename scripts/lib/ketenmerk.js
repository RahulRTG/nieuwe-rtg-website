'use strict';
/* WELKE GATEN VAN DE KETEN EEN STAP VAN DE SLOTSUITE IN DEZELFDE VORM DRAAIT.
   Een afgeleide stap draagt zijn gat als derde element (scripts/slotsuite.js,
   gelijkAan). Draait een tweede werkstroom precies dezelfde benen, dan staat
   dat gat ernaast in `ook` (tweelingen, daar). Alleen een gat waarvan de stap
   het doel ook echt aanroept, telt mee. */
function merkenVan(stap) {
  const merk = stap && stap[2];
  if (!merk || !merk.keten) return [];
  const args = (stap[1] && stap[1][1]) || [];
  return [merk.keten, ...(merk.ook || [])].filter(k => args.includes(k.doel));
}
const sleutelVan = k => k.werkstroom + ':' + k.regel + ' ' + k.doel;
module.exports = { merkenVan, sleutelVan };
