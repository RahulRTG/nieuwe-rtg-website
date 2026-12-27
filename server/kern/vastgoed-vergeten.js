/* BIJ EEN MAKELAAR, ALS EEN KIJKER WEGGAAT (AVG art. 17), gevraagd door
   ./vergeten/eigenladen.js. De routes staan in routes/member/handel/vastgoed.js en
   routes/supplier/vastgoed/deals.js.

   EEN BOD OF EEN BEZICHTIGING DIE NOG LIEP WORDT INGETROKKEN. Anders kon de makelaar het bod
   aannemen van iemand die er niet meer is: dan ging het pand onder optie en kwam er een
   factuur. De toegang zonder sleutel vervalt mee. Wat al was afgehandeld of geweest houdt
   zijn stand. Het pand, het bedrag en het moment blijven, want die zijn van de makelaar; zijn
   sleutel, zijn codenaam en zijn wens gaan eruit.

   Van een pand dat gericht aan hem was aangeboden gaat zijn sleutel uit de lijst. */
'use strict';
const doorgang = require('./vergeten/doorgang');
const { WEG } = require('../lib/heelnaam');

const rijen = (x) => (Array.isArray(x) ? x : []).filter(Boolean);

module.exports = ({ db, sseToSupplier }) => function vastgoedVergeet(key) {
  if (!key) return;
  const tak = doorgang(db), makelaars = new Set();
  const vanHem = (naam) => rijen(tak(naam)).filter((r) => r.key === key);
  const eruit = (r, loopt) => {
    if (loopt) { r.status = 'ingetrokken'; makelaars.add(r.supplierCode); }
    Object.assign(r, { key: null, codename: WEG });
  };
  for (const b of vanHem('bezichtigingen')) {
    eruit(b, b.status === 'aangevraagd' || (b.status === 'bevestigd' && !(Date.parse(b.moment) < Date.now())));
    b.wens = null;
    if (b.status === 'ingetrokken') delete b.keyless;
  }
  for (const b of vanHem('biedingen')) eruit(b, b.status === 'open' || b.status === 'tegenbod');
  for (const a of rijen(tak('vastgoedAanbod'))) {
    if (Array.isArray(a.aanKeys) && a.aanKeys.includes(key)) a.aanKeys = a.aanKeys.filter((k) => k !== key);
  }
  for (const code of makelaars) sseToSupplier(code, 'sync', { scope: 'vastgoed' });
};
