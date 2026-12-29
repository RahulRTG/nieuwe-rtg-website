/* LEEST DEZE FUNCTIE ALLEEN? -- het meetgereedschap onder test/leeszonderscheppen-verse-database.test.js
   en test/leeszonderopruimen.test.js. De weging is die van de responsepoort zelf (server/db/legebak.js)
   en geen kopie ervan. */
'use strict';
const assert = require('node:assert/strict');
const { zonderLegeBakken } = require('../../server/db/legebak');

function vers(data = {}) {
  let saves = 0;
  return { db: { data }, save: () => { saves++; }, saves: () => saves };
}
/* De collecties waar de responsepoort op zou weigeren, met wat er nu in staat. */
function geweigerd(voor, na) {
  const a = JSON.parse(voor), b = JSON.parse(na);
  const anders = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  return zonderLegeBakken(anders.map(k => ({ sleutel: k, basisBestaat: k in a, basisJson: JSON.stringify(a[k]),
    waardeBestaat: k in b, waardeJson: JSON.stringify(b[k]) }))).map(w => w.sleutel + ' = ' + String(w.waardeJson).slice(0, 200));
}
/* Elke lezer apart, zodat een rode regel zegt WIE er iets neerzette. */
function leestAlleen({ db, saves }, lezers) {
  for (const [wat, lees] of Object.entries(lezers)) {
    const voor = JSON.stringify(db.data), teller = saves();
    lees();
    assert.deepEqual(geweigerd(voor, JSON.stringify(db.data)), [], wat + ' verandert de opslag niet');
    assert.equal(saves(), teller, wat + ' bewaart niets');
  }
}
/* En de schrijver: hij verandert de echte opslag en bevestigt dat met save(). */
function schrijft({ db, saves }, wat, doe) {
  const voor = JSON.stringify(db.data), teller = saves();
  const uit = doe();
  assert.notEqual(JSON.stringify(db.data), voor, wat + ' landt in de opslag');
  assert.ok(saves() > teller, wat + ' wordt bewaard');
  return uit;
}

module.exports = { vers, geweigerd, leestAlleen, schrijft };
