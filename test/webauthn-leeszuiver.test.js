'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { maakWebauthn } = require('../server/kern/webauthn');

test('passkeylijst en verwijderhistorie lezen maken geen collecties of accountregels aan', () => {
  for (const db of [{}, { webauthn: {}, webauthnSpoor: {} }]) {
    const voor = JSON.stringify(db);
    const kern = maakWebauthn({ db: { data: db }, save: () => { throw Error('lezen slaat niet op'); }, accounts: {}, schoon: String });
    assert.deepEqual(kern.webauthnLijst({ id: 'a' }), { status: 200, sleutels: [], spoor: [] });
    assert.deepEqual(kern.webauthnSpoor({ id: 'b' }), []);
    assert.deepEqual(kern.webauthnSpoor(null), []);
    assert.equal(JSON.stringify(db), voor);
  }
});

test('alleen verwijderen bewaart de begrensde historie, zonder credential-id', () => {
  const db = { webauthn: { a: [{ id: 'credential-geheim', naam: 'Mijn toestel', at: '2026-01-01' }] } };
  let saves = 0;
  const opslag = { data: db, writable: true };
  const bewerkCollectie = require('../server/db/collectie-bewerken')({ store: 'json', db: opslag,
    saveDuurzaam: () => { saves++; return { duurzaam: true }; } });
  const kern = maakWebauthn({ db: opslag, bewerkCollectie, accounts: {}, schoon: String });
  assert.equal(kern.webauthnLijst({ id: 'a' }).sleutels.length, 1);
  assert.equal(db.webauthnSpoor, undefined);
  const weg = kern.webauthnWeg({ id: 'a' }, 'credential-geheim');
  assert.equal(weg.status, 200); assert.equal(weg.laatste, true); assert.equal(saves, 1);
  assert.equal(weg.spoor.length, 1); assert.equal(weg.spoor[0].naam, 'Mijn toestel');
  assert.ok(!JSON.stringify(weg.spoor).includes('credential-geheim'));
  const voor = JSON.stringify(db);
  assert.equal(kern.webauthnLijst({ id: 'a' }).spoor.length, 1);
  assert.equal(kern.webauthnLijst({ id: 'b' }).spoor.length, 0);
  assert.equal(kern.webauthnWeg({ id: 'a' }, 'credential-geheim').status, 404);
  assert.equal(JSON.stringify(db), voor); assert.equal(saves, 1);
});
