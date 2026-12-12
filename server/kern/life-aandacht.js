/* Aandacht op basis van bestaande doelen en afspraken. Dit beeld schept
   geen urgentie en mag rust aangeven wanneer niets om aandacht vraagt. */
'use strict';
const DAG = 86400000;
const { plusDagen } = require('./tijdzone');
function winstVan({ beeld, lopend, komend, vandaag }) {
  const bijna = lopend.find(d => d.mijlpalen && d.mijlpalen.length &&
    new Date(d.mijlpalen[0].op) - new Date(vandaag) <= 3 * DAG);
  if (bijna) {
    return { kop: 'Uw eerstvolgende stap', tekst: bijna.titel + ': ' + bijna.bericht.replace(/^Volgende stap: /, '') };
  }
  const straks = komend.find(a => a.datum === vandaag || a.datum === plusDagen(vandaag, 1));
  if (straks) {
    return { kop: straks.datum === vandaag ? 'Vandaag' : 'Morgen',
      tekst: straks.wat + ' bij ' + straks.waar + ', ' + straks.tijd + '.' };
  }
  if (beeld && beeld.vrijeDagen === 0) {
    return { kop: 'Rust', tekst: 'Er staat de komende week geen enkele lege dag in uw agenda. Niks doen is ook een afspraak.' };
  }
  if (!lopend.length && (!beeld || beeld.vrijeDagen >= 5)) {
    return { kop: 'Rustig', tekst: 'Er is niets dat om uw aandacht vraagt. Wilt u ergens naartoe werken, dan begint dat bij Doelen.' };
  }
  return { kop: 'Rustig', tekst: 'Er is vandaag niets dat om uw aandacht vraagt.' };
}
module.exports = { winstVan };
