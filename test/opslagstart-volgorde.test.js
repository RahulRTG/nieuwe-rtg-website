'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const opslagStart = require('../server/opzet/opslagstart');
const draai = () => new Promise(resolve => setImmediate(resolve));
function uitgesteld() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}
function fixture(STORE = 'postgres', DEMO = true, ruimDemo = null) {
  const opslag = uitgesteld(), accounts = uitgesteld(), spoor = [];
  opslagStart({ db: { writable: true }, STORE, DEMO, log: { warn() {}, uitzondering: (e, bij) => spoor.push(bij.bron + ': ' + e.message) },
    ...(ruimDemo ? { ruimDemo: async () => { spoor.push('opruiming'); await ruimDemo(); } } : {}),
    initRealtime: () => spoor.push('basis'), startGedeeld: async () => {}, startSqliteSync() {},
    startPostgres: async voorGereed => { await opslag.promise; await voorGereed(); },
    accounts: { startPostgres: () => accounts.promise },
    zetEigenaarsAccount: () => spoor.push('eigenaar'),
    demoPapieren: () => spoor.push('papieren') });
  return { opslag, accounts, spoor };
}
for (const eerste of ['opslag', 'accounts']) {
  test('PG-demo wacht op beide bronnen: ' + eerste + ' wordt eerst gereed', async () => {
    const f = fixture();
    assert.deepEqual(f.spoor, ['basis']);
    f[eerste].resolve(); await draai();
    assert.deepEqual(f.spoor, ['basis']);
    f[eerste === 'opslag' ? 'accounts' : 'opslag'].resolve(); await draai();
    assert.deepEqual(f.spoor, ['basis', 'eigenaar', 'papieren']);
    await draai();
    assert.equal(f.spoor.filter(x => x === 'papieren').length, 1);
  });
}
test('lokale demo behoudt directe papieren na basisinitialisatie', async () => {
  const f = fixture('sqlite');
  assert.deepEqual(f.spoor, ['basis', 'papieren']);
  f.opslag.resolve(); f.accounts.resolve(); await draai();
  assert.deepEqual(f.spoor, ['basis', 'papieren', 'eigenaar']);
});
test('productie zaait geen demoaccounts of papieren', async () => {
  const f = fixture('postgres', false, () => {});
  f.opslag.resolve(); f.accounts.resolve(); await draai(); await draai();
  assert.deepEqual(f.spoor, ['basis', 'opruiming']);
});
test('is er geen opruimer aangesloten, dan zegt het log dat', async () => {
  const f = fixture('postgres', false);
  f.opslag.resolve(); f.accounts.resolve(); await draai(); await draai();
  assert.equal(f.spoor.length, 2); assert.match(f.spoor[1], /^demo-opruiming: .*is not a function/);
});
for (const eerste of ['opslag', 'accounts']) {
  test('productie op PostgreSQL ruimt demoresten een keer op, zodra beide bronnen er zijn: ' + eerste + ' eerst', async () => {
    const f = fixture('postgres', false, () => {});
    f[eerste].resolve(); await draai();
    assert.deepEqual(f.spoor, ['basis'], 'nog niet: de andere bron ontbreekt');
    f[eerste === 'opslag' ? 'accounts' : 'opslag'].resolve(); await draai(); await draai();
    assert.deepEqual(f.spoor, ['basis', 'opruiming']);
  });
}
test('een mislukte opruiming komt in het log en houdt de start niet tegen', async () => {
  const f = fixture('postgres', false, () => { throw new Error('nu even niet'); });
  f.opslag.resolve(); f.accounts.resolve(); await draai(); await draai();
  assert.deepEqual(f.spoor, ['basis', 'opruiming', 'demo-opruiming: nu even niet']);
});
test('in de demo zelf, en op de lokale opslag, draait die opruiming niet', async () => {
  for (const [store, demo] of [['postgres', true], ['sqlite', false], ['sqlite', true]]) {
    const f = fixture(store, demo, () => {});
    f.opslag.resolve(); f.accounts.resolve(); await draai(); await draai();
    assert.equal(f.spoor.includes('opruiming'), false, store + ' demo=' + demo);
  }
});
test('een mislukte accountstart houdt de seed tegen tot de herkansing slaagt', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'warn', () => {});
  let pogingen = 0, papieren = 0, kernKlaar = false;
  opslagStart({ db: { writable: true }, STORE: 'postgres', DEMO: true,
    log: { warn() {}, uitzondering() {} }, initRealtime() {},
    startGedeeld: async () => {}, startSqliteSync() {},
    startPostgres: async voorGereed => { await voorGereed(); kernKlaar = true; },
    accounts: { startPostgres: async () => { if (++pogingen === 1) throw Error('tijdelijk onbereikbaar'); } },
    zetEigenaarsAccount() {}, demoPapieren: () => { papieren++; } });
  await draai();
  assert.equal(pogingen, 1); assert.equal(papieren, 0); assert.equal(kernKlaar, false);
  t.mock.timers.tick(30000); await draai();
  assert.equal(pogingen, 2); assert.equal(papieren, 1); assert.equal(kernKlaar, true);
});

test('lokale eigenaarsbootstrap wacht op de afgeronde SQLite-startPromise', async () => {
  const ledger = uitgesteld(), spoor = [];
  opslagStart({ db: { writable: true }, STORE: 'sqlite', DEMO: true,
    log: { warn() {}, uitzondering() {} }, initRealtime: () => spoor.push('basis'),
    startGedeeld: async () => {}, startSqliteSync: () => ledger.promise,
    startPostgres: async () => false, accounts: { startPostgres: async () => {} },
    zetEigenaarsAccount: () => spoor.push('eigenaar'), demoPapieren: () => spoor.push('papieren') });
  await draai();
  assert.deepEqual(spoor, ['basis', 'papieren'], 'een inerte PG-start verklaart SQLite niet gereed');
  ledger.resolve(); await draai();
  assert.deepEqual(spoor, ['basis', 'papieren', 'eigenaar']);
});

test('de bestaande herhaalroute herkanst mislukte SQLite-start zonder voortijdige bootstrap', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'warn', () => {});
  const ledger = uitgesteld();
  let pogingen = 0, eigenaren = 0, fouten = 0;
  opslagStart({ db: { writable: true }, STORE: 'sqlite', DEMO: true,
    log: { warn() {}, uitzondering() { fouten++; } }, initRealtime() {},
    startGedeeld: async () => {}, startPostgres: async () => false,
    startSqliteSync: async () => { if (++pogingen === 1) throw Error('schema tijdelijk gesloten'); await ledger.promise; },
    accounts: { startPostgres: async () => {} },
    zetEigenaarsAccount: () => { eigenaren++; }, demoPapieren() {} });
  await draai();
  assert.equal(pogingen, 1); assert.equal(eigenaren, 0); assert.equal(fouten, 1);
  t.mock.timers.tick(30000); await draai();
  assert.equal(pogingen, 2); assert.equal(eigenaren, 0);
  t.mock.timers.tick(30000); await draai();
  assert.equal(pogingen, 2, 'een nog lopende start krijgt geen parallelle herkansing');
  ledger.resolve(); await draai();
  assert.equal(eigenaren, 1);
  t.mock.timers.tick(30000); await draai();
  assert.equal(pogingen, 2, 'na voltooiing blijft de herkansing gestopt');
});

test('standby stelt schrijvende PG-start uit en promotie gebruikt dezelfde pre-ready seed', async () => {
  const db = { writable: false }, account = uitgesteld(), spoor = [];
  const eigenaar = opslagStart({ db, STORE: 'postgres', DEMO: true,
    log: { warn() {}, uitzondering() {} }, initRealtime() {},
    startGedeeld: async () => {}, startSqliteSync: async () => {},
    startPostgres: async voorGereed => { spoor.push('migraties'); await voorGereed(); spoor.push('gereed'); return true; },
    accounts: { startPostgres: () => account.promise },
    zetEigenaarsAccount: () => spoor.push('eigenaar'), demoPapieren: () => spoor.push('papieren') });
  await draai();
  assert.deepEqual(spoor, [], 'een standby mag geen schrijvende migraties starten');
  db.writable = true;
  const start = eigenaar.herstartPostgres(); await draai();
  assert.deepEqual(spoor, ['migraties'], 'demo wacht ook bij promotie op de accountspiegel');
  account.resolve(); await start;
  assert.deepEqual(spoor, ['migraties', 'eigenaar', 'papieren', 'gereed']);
});
