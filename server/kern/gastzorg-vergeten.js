/* LIVE LOCATIE DELEN, ALS HET LID WEGGAAT (AVG art. 17), gevraagd door
   ./vergeten/eigenladen.js.

   Een gast deelt zijn plek met een zaak tot een van beiden het uitzet (./gastzorg.js). Zijn
   positie ging al weg, maar de deling niet: de zaak bleef hem op haar scherm zien staan, met
   zijn codenaam en de stand "actief", en hij kon het zelf niet meer uitzetten. Een deling is
   geen administratie van de zaak; de rij gaat dus in haar geheel weg, ook een die al was
   gestopt. Een open scherm van de zaak haalt de lijst daarna opnieuw op.

   Het zorgprofiel zelf gaat in ./vergeten/eigen.js. Hier gaat nog weg wanneer een zaak het
   voor het laatst las: `zorgInzageStil` heet naar zijn sleutel en die van de zaak. */
'use strict';
const doorgang = require('./vergeten/doorgang');

module.exports = ({ db, sseToSupplier }) => function gastzorgVergeet(key) {
  if (!key) return;
  const tak = doorgang(db), delen = tak('locatieDelen'), gelezen = tak('zorgInzageStil');
  const zaken = new Set();
  for (let n = Array.isArray(delen) ? delen.length - 1 : -1; n >= 0; n--) {
    if (!delen[n] || delen[n].key !== key) continue;
    if (delen[n].status === 'actief') zaken.add(delen[n].supplierCode);
    delen.splice(n, 1);
  }
  for (const k of Object.keys(gelezen || {})) if (k.startsWith(key + '|')) delete gelezen[k];
  for (const code of zaken) sseToSupplier(code, 'sync', { scope: 'gastloc' });
};
