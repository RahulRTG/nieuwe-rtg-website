/* Datumtaal voor persoonlijke herinneringen en bevestigde acties.
   Interpreteert tijd; leest geen profiel en voert geen handeling uit. */
'use strict';
/* ---- datums verstaan: "3 augustus" in een weetje wordt een echt seintje ---- */
const MAANDEN = {
  januari: 1, februari: 2, maart: 3, april: 4, mei: 5, juni: 6, juli: 7,
  augustus: 8, september: 9, oktober: 10, november: 11, december: 12,
  january: 1, february: 2, march: 3, may: 5, june: 6, july: 7, august: 8, october: 10
};
const tijdzone = require('../tijdzone');
const vandaag = () => tijdzone.datumIn(); // de dag van het huis, ook in het eerste uur na middernacht
function datumUit(tekst) {
  const m = String(tekst).toLowerCase().match(/(\d{1,2})\s+(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december|january|february|march|may|june|july|august|october)/);
  if (!m) return null;
  const dag = parseInt(m[1], 10), maand = MAANDEN[m[2]];
  if (!(dag >= 1 && dag <= 31)) return null;
  const jaar = Number(vandaag().slice(0, 4));
  const dd = j => j + '-' + String(maand).padStart(2, '0') + '-' + String(dag).padStart(2, '0');
  return dd(jaar) >= vandaag() ? dd(jaar) : dd(jaar + 1);
}
const dagenTot = datum => Math.round((Date.parse(datum) - Date.parse(vandaag())) / 86400000);
const plusDagen = n => tijdzone.plusDagen(vandaag(), n);
const wanneer = d => d <= 0 ? 'vandaag' : d === 1 ? 'morgen' : 'over ' + d + ' dagen';
// een dag uit een zin: 2026-08-03, "vandaag", "morgen" of "3 augustus"
const datumInZin = txt => (String(txt).match(/\d{4}-\d{2}-\d{2}/) || [])[0] ||
  (/\bvandaag\b/i.test(txt) ? vandaag() : /\bovermorgen\b/i.test(txt) ? plusDagen(2) : /\bmorgen\b/i.test(txt) ? plusDagen(1) : datumUit(txt));

module.exports = { MAANDEN, vandaag, datumUit, dagenTot, plusDagen, wanneer, datumInZin };
