/* BEWIJS: werk na de commit krijgt op PostgreSQL een eigen context en een eigen
   commit, en laat elders alles zoals het was. De commit is hier een double; de
   echte keten (betaling, factuur, volgende klant) loopt in
   test/grand-integratie.pg.test.js.
   MUTATIE: laat voer() altijd fn() doen en toets 1 zakt. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const context = require('../server/db/verzoekcontext');
const { koppel, voer } = require('../server/db/achtergrondverzoek');

function double({ actief = true, fouten = [] } = {}) {
  const spoor = [];
  koppel({ actief: () => actief, commits: { teCommitten: c => c.opslaan,
    async leesBij() { spoor.push('bijlezen'); },
    async commit() { spoor.push('commit'); const f = fouten.shift(); if (f) throw f; } } });
  return spoor;
}
test.after(() => koppel(null));

test('1. een save() buiten een verzoek krijgt een eigen commit, en het effect volgt daarna', async () => {
  const spoor = double();
  const uit = await voer(() => {
    assert.equal(context.noteerSave(), true, 'er is een eigenaar voor deze mutatie');
    context.haakNaCommit(() => spoor.push('effect'));
    return 'klaar';
  });
  assert.equal(uit, 'klaar'); assert.deepEqual(spoor, ['commit', 'effect']);
  assert.equal(context.huidige(), null);
});

test('2. binnen een lopend verzoek commit alleen dat verzoek', async () => {
  const spoor = double(), ctx = context.nieuw(null);
  await context.voer(ctx, () => voer(() => { assert.equal(context.huidige(), ctx); context.noteerSave(); }));
  assert.deepEqual(spoor, []); assert.equal(ctx.opslaan, true); context.sluit(ctx);
});

test('3. zonder PostgreSQL loopt het werk zoals altijd', async () => {
  const spoor = double({ actief: false });
  await voer(() => assert.equal(context.huidige(), null));
  assert.deepEqual(spoor, []);
});

test('4. een conflict krijgt een herkansing; een andere fout niet, en geen van beide geeft een vals effect', async () => {
  const conflict = Object.assign(new Error('conflict'), { code: 'PG_REQUEST_CONFLICT' });
  let spoor = double({ fouten: [conflict] });
  const werk = () => { context.noteerSave(); context.haakNaCommit(() => spoor.push('effect')); };
  await voer(werk); assert.deepEqual(spoor, ['commit', 'bijlezen', 'commit', 'effect']);
  spoor = double({ fouten: [new Error('stuk')] });
  await assert.rejects(voer(werk), /stuk/); assert.deepEqual(spoor, ['commit']);
});
