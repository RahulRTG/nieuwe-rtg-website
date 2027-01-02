'use strict';
// Expliciete toestemming voor de synthetische bron; bestaande HTTP-controles blijven gelden.
const { metBroncontrole } = require('../server/ai-context');
const test = require('node:test');
const assert = require('node:assert/strict');
function omgeving() {
  const db = { data: { suppliers: [], fluister: {} }, writable: true }; let opgeslagen;
  const k = require('../server/kern/fluister')({ db, save() { opgeslagen = JSON.stringify(db.data); }, acties: {},
    schoon: (v, n) => typeof v === 'string' ? v.slice(0, n) : '' });
  k.fluisterOnthoud('user-17', 'SYNTHETISCH-PRIVE');
  db.data.fluister['user-17'].geseind = { 'SYNTHETISCH-PRIVE · morgen': '2026-01-01' };
  db.data.fluister['user-18'] = { weetjes: [], geseind: { 'ANDER-PROFIEL': '2026-01-01' } };
  return { k, db, bewaard: () => JSON.parse(opgeslagen) };
}
for (const ingang of ['alles', 'individueel', 'gesprek']) test('afgeleid seingeheugen verdwijnt via ' + ingang, async () => {
  const x = omgeving();
  if (ingang === 'gesprek') await metBroncontrole(() => true, () => x.k.fluisterZeg('user-17', 'Testlid', 'vergeet alles'));
  else x.k.fluisterVergeet('user-17', ingang === 'alles' ? 'alles' : 0, x.k.fluisterProfiel('user-17').wisVersie);
  assert.deepEqual(x.db.data.fluister['user-17'].geseind, {});
  assert.doesNotMatch(JSON.stringify(x.bewaard().fluister['user-17']), /SYNTHETISCH-PRIVE/);
  assert.deepEqual(x.bewaard().fluister['user-18'].geseind, { 'ANDER-PROFIEL': '2026-01-01' });
});
test('ongeldige wisopdracht laat seingeheugen intact', () => {
  const x = omgeving(); const voor = structuredClone(x.db.data.fluister);
  assert.equal(x.k.fluisterVergeet('user-17', 99).status, 404);
  assert.deepEqual(x.db.data.fluister, voor);
});
