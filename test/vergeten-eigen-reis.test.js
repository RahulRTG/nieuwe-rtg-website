/* VERGETEN: WAT ALLEEN OVER DIT LID GAAT EN EEN LAAG DIEPER LIGT.

   test/vergeten.test.js veegt na de echte route door de hele database, maar ziet
   alleen wat zijn testlid onderweg aanraakt. Drie dingen uit server/kern/vergeten/
   eigen.js vragen een stand die daar niet voorkomt, en staan daarom hier los: een
   oplading voor een hele reis, een getekende overeenkomst naast een paspoort, en
   een ander lid dat er vlak naast ligt en niets mag verliezen.

   Draai los: node --test test/vergeten-eigen-reis.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const WILMA = 'user-90', WCN = 'Wilma Wegduiker', BRAM = 'user-901', BCN = 'Wilma Wegduikers';

function wis(data) {
  const db = { data: Object.assign({ cvs: {}, live: {}, posts: [], notifications: {} }, data) };
  require('../server/kern/vergeten/eigen')({ db }).wisEigen(WILMA, () => {}, new Set(), WCN);
  return db.data;
}

test('de eigen opladingen gaan uit de ring van RTG Pay, met het nummer van de hele reis erin', () => {
  /* De sleutel van een oplading is 'oplaad:<codenaam>:<herhaalsleutel>'. Kocht het
     lid een kaartje binnen een hele reis, dan is dat laatste 'kaartlaad:hr:<reis>:…'
     en staan codenaam en reis dus naast elkaar in een technische ring. */
  const eigen = ['oplaad:' + WCN + ':kaartlaad:hr:hr1:voor-1-k1', 'oplaad:' + WCN + ':los'];
  const blijft = ['oplaad:' + BCN + ':kaartlaad:hr:hr2:voor-1-k1',
    // de zaak betaalde haar terug; herhaalt die dat, dan mag het geld niet dubbel landen
    'zaakterug:' + WCN + ':annulering-7', 'stuur:' + BCN + ':x'];
  const ring = () => Object.fromEntries(eigen.concat(blijft).map(k => [k, { ok: true }]));
  const d = wis({ payIdem: Object.assign({ _keys: eigen.concat(blijft) }, ring()), payIdemAfdruk: ring() });
  assert.deepEqual(d.payIdem._keys, blijft);
  assert.deepEqual(Object.keys(d.payIdem).filter(k => k !== '_keys'), blijft);
  assert.deepEqual(Object.keys(d.payIdemAfdruk), blijft);
});

test('het paspoort uit de intake gaat weg; wat iemand tekende blijft als bewijs', () => {
  const profiel = extra => Object.assign({ velden: { woonplaats: 'Delft' }, ondertekend: {},
    paspoort: { nummer: 'NX1234567', nationaliteit: 'Nederlandse', geboortedatum: '1990-05-05' } }, extra);
  const getekend = { rtg: { versie: 3, hash: 'h', at: '2026-01-01' } };
  const zonder = wis({ onboarding: { scopes: {}, profielen: { [WILMA]: profiel(), [BRAM]: profiel() } } }).onboarding.profielen;
  assert.deepEqual(Object.keys(zonder), [BRAM], 'niets getekend: het hele profiel gaat weg, dat van een ander niet');
  assert.equal(zonder[BRAM].paspoort.nummer, 'NX1234567');
  const met = wis({ onboarding: { scopes: {}, profielen: { [WILMA]: profiel({ ondertekend: getekend }) } } }).onboarding.profielen[WILMA];
  assert.deepEqual(met, { velden: {}, ondertekend: getekend }, 'wel getekend: alleen de ontvangst blijft over');
});

test('de eigen agenda gaat weg, met de visumtaak die een boekingnummer draagt', () => {
  const taak = id => [{ id: 'ag' + id, titel: 'Reistoestemming aanvragen voor Verenigde Staten', bron: 'reis:bk_' + id }];
  const d = wis({ agendas: { ['lid:' + WILMA]: taak(1), ['lid:' + BRAM]: taak(2), 'sup:DEMO': [] } });
  assert.deepEqual(Object.keys(d.agendas), ['lid:' + BRAM, 'sup:DEMO']);
});
