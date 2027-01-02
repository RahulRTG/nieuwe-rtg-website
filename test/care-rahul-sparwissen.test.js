'use strict';
// Expliciete toestemming voor de synthetische bron; bestaande HTTP-controles blijven gelden.
const { metBroncontrole } = require('../server/ai-context');
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/fluister');
const NU = new Date('2026-01-03T11:00:00Z');
function omgeving() {
  const db = { data: { suppliers: [], fluister: {} }, writable: true };
  const meldingen = [];
  let opgeslagen;
  const bouw = () => maak({ db, save() { opgeslagen = JSON.stringify(db.data); },
    schoon: (v, n) => typeof v === 'string' ? v.slice(0, n) : '', acties: {},
    // Deze fixture heeft alleen een afleverlog, geen opgeslagen meldingenbak.
    notify: Object.assign((key, bericht) => meldingen.push({ key, bericht }), {
      wisFluister: () => ({ ok: true, verwijderd: 0 })
    }) });
  let k = bouw();
  k.sparParkeer('user-17', 'SYNTHETISCH-PRIVE-ONDERWERP', 'gesprek');
  k.sparParkeer('user-17', 'SYNTHETISCH-BESPROKEN', 'app');
  const id = k.sparLijst('user-17').spar.find(x => x.tekst === 'SYNTHETISCH-BESPROKEN').id;
  k.sparStatus('user-17', id, 'besproken');
  k.fluisterOnthoud('user-17', 'SYNTHETISCH-WEETJE');
  return { db, meldingen, get k() { return k; },
    herlaad() { db.data = JSON.parse(opgeslagen); k = bouw(); },
    bewaard: () => JSON.parse(opgeslagen) };
}
for (const ingang of ['kern', 'gesprek']) test('alles wissen verwijdert open en besproken sparonderwerpen via ' + ingang, async () => {
  const x = omgeving();
  if (ingang === 'kern') x.k.fluisterVergeet('user-17', 'alles');
  else await metBroncontrole(() => true, () => x.k.fluisterZeg('user-17', 'Testlid', 'vergeet alles'));
  assert.deepEqual(x.k.sparLijst('user-17').spar, []);
  assert.deepEqual(x.bewaard().fluister['user-17'].spar, []);
});
for (const ingang of ['kern', 'gesprek']) test('na alles wissen volgt ook na herladen geen oude sparmelding via ' + ingang, async () => {
  const x = omgeving();
  if (ingang === 'kern') x.k.fluisterVergeet('user-17', 'alles');
  else await metBroncontrole(() => true, () => x.k.fluisterZeg('user-17', 'Testlid', 'vergeet alles'));
  x.herlaad();
  assert.equal(x.k.sparSweepVoor('user-17', NU), 0);
  assert.deepEqual(x.meldingen, []);
});
test('kernwisopdracht ruimt dezelfde korte geheugenvelden op als het gesprek', () => {
  const x = omgeving(); const p = x.db.data.fluister['user-17'];
  Object.assign(p, { focus: { films: 3 }, wacht: { tekst: 'VOORSTEL' }, wachtGeg: { tekst: 'VRAAG' }, concepten: [{ tekst: 'CONCEPT' }] });
  x.k.fluisterVergeet('user-17', 'alles');
  const b = x.bewaard().fluister['user-17'];
  assert.deepEqual(b.focus, {}); assert.equal(b.wacht, null);
  assert.equal(b.wachtGeg, null); assert.deepEqual(b.concepten, []);
});
test('alles wissen verandert het geheugen van een ander profiel niet', () => {
  const x = omgeving(); x.k.sparParkeer('user-18', 'ANDER-PROFIEL', 'app');
  const voor = structuredClone(x.db.data.fluister['user-18']);
  x.k.fluisterVergeet('user-17', 'alles');
  assert.deepEqual(x.db.data.fluister['user-18'], voor);
});
test('een afzonderlijk weetje wissen verwijdert geen onafhankelijk sparonderwerp', () => {
  const x = omgeving(); const voor = structuredClone(x.db.data.fluister['user-17'].spar);
  x.k.fluisterVergeet('user-17', 0, x.k.fluisterProfiel('user-17').wisVersie);
  assert.deepEqual(x.db.data.fluister['user-17'].spar, voor);
});
test('na alles wissen kan de gebruiker bewust een nieuw sparonderwerp parkeren', () => {
  const x = omgeving(); x.k.fluisterVergeet('user-17', 'alles');
  x.k.sparParkeer('user-17', 'NIEUW-ONDERWERP', 'app');
  assert.equal(x.k.sparSweepVoor('user-17', NU), 1);
  assert.equal(x.meldingen.length, 1);
  assert.equal(x.k.sparLijst('user-17').spar[0].tekst, 'NIEUW-ONDERWERP');
  assert.match(x.meldingen[0].bericht.body, /sparren/i);
  assert.doesNotMatch(JSON.stringify(x.meldingen), /NIEUW-ONDERWERP/);
  assert.doesNotMatch(JSON.stringify(x.db.data.fluister['user-17']), /SYNTHETISCH-PRIVE-ONDERWERP|SYNTHETISCH-BESPROKEN/);
});
