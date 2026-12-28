/* EEN DATAMAP DIE OOIT ALS DEMO DRAAIDE, EN NU ECHT WORDT, op de lokale opslag. Wat er precies wordt
   nagekeken staat in test/lib/demonaarproductie.js; op PostgreSQL doet demo-naar-productie.pg.test.js het. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { demoWachtwoordDicht } = require('../server/testomgeving');
const { demoNaarProductie } = require('./lib/demonaarproductie');

test('het demowachtwoord is dicht buiten Magnaat Test, en alleen dat wachtwoord', () => {
  const prod = { NODE_ENV: 'production' };
  assert.equal(demoWachtwoordDicht('Imran', prod), true);
  assert.equal(demoWachtwoordDicht('Imran', {}), true, 'ook als NODE_ENV niets zegt');
  assert.equal(demoWachtwoordDicht('eigenproef', { ...prod, DEMO_PASS: 'eigenproef' }), true, 'ook een eigen demowachtwoord');
  assert.equal(demoWachtwoordDicht('Imran', { RTG_MAGNAAT_TEST: '1' }), false);
  for (const w of ['imran', 'Imran1', '', undefined, null]) assert.equal(demoWachtwoordDicht(w, prod), false, String(w));
});

/* De opruiming na het laden, met een accountlaag die nog bezig is. */
test('de opruiming na het laden wacht een lopende accountwijziging af, en geeft andere fouten door', async t => {
  t.mock.method(console, 'warn', () => {}); t.mock.method(console, 'log', () => {});
  const fout = code => Object.assign(new Error(code), { code });
  const ruim = async (antwoorden, opties) => {
    const begin = () => [{ code: 'DEMOZAAK', geseed: true }, { code: 'ECHT' }];
    const spoor = [], db = { writable: true, data: { suppliers: begin() } };
    const accounts = { findByLogin: naam => ({ id: naam === 'Rahul' ? 1 : 2 }), zetSessiegrens: id => spoor.push('sessies ' + id),
      deactivateStaffVanZaak: code => {
        const a = antwoorden.shift();
        if (a) { db.data.suppliers = begin(); throw fout(a); } // een mislukte vastlegging draait alles terug
        spoor.push('personeel ' + code); return 3;
      } };
    let e = null;
    try { await require('../server/kern/initdata/na-laden')({ db, save: () => spoor.push('save'), accounts, DEMO: false, ...opties }); } catch (x) { e = x.code; }
    return { spoor, e, zaken: db.data.suppliers.map(s => s.code) };
  };
  assert.deepEqual(await ruim([]), { spoor: ['personeel DEMOZAAK', 'sessies 2', 'sessies 1', 'save'], e: null, zaken: ['ECHT'] });
  const wachtte = await ruim(['PG_ACCOUNTS_BEZET', 'PG_ACCOUNTS_BEZET', '']);
  assert.deepEqual([wachtte.e, wachtte.zaken], [null, ['ECHT']], 'bezet is geen fout maar even wachten');
  assert.equal((await ruim(['PG_ACCOUNTS_BEZET', 'PG_ACCOUNTS_BEZET', 'PG_ACCOUNTS_BEZET'], { pogingen: 3 })).e, 'PG_ACCOUNTS_BEZET', 'en niet eindeloos');
  assert.equal((await ruim(['IETS_ANDERS'])).e, 'IETS_ANDERS');
  assert.deepEqual((await ruim([], { DEMO: true })).spoor, [], 'in de demo blijft alles staan');
});

test('eerst demo, dan productie: de demo is weg en dicht, een echt lid komt er nog in', async () => {
  await demoNaarProductie({ extra: { DATABASE_URL: '', PG_URL: '', REDIS_URL: '' }, staf: map => {
    const db = new DatabaseSync(path.join(map, 'rtg.db'), { readOnly: true });
    try { return db.prepare('SELECT count(*) n FROM supplier_staff WHERE active = 1').get().n; } finally { db.close(); }
  } });
});
