/* EEN DATAMAP DIE OOIT ALS DEMO DRAAIDE, EN NU ECHT WORDT, op de lokale opslag. Wat er precies wordt
   nagekeken staat in test/lib/demonaarproductie.js; op PostgreSQL doet demo-naar-productie.pg.test.js het. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { demoWachtwoordDicht } = require('../server/testomgeving');
const { OWNER_EMAIL } = require('../server/eigenaar');
const { demoNaarProductie } = require('./lib/demonaarproductie');

test('de demowachtwoorden zijn dicht buiten Magnaat Test, en alleen die', () => {
  const prod = { NODE_ENV: 'production' };
  assert.equal(demoWachtwoordDicht('Imran', prod), true);
  assert.equal(demoWachtwoordDicht('Imran', {}), true, 'ook als NODE_ENV niets zegt');
  assert.equal(demoWachtwoordDicht('eigenproef', { ...prod, DEMO_PASS: 'eigenproef' }), true, 'ook een eigen demowachtwoord');
  assert.equal(demoWachtwoordDicht('werk', prod), true, 'dat van het personeel net zo goed');
  assert.equal(demoWachtwoordDicht('eigenploeg', { ...prod, DEMO_STAFF_PASS: 'eigenploeg' }), true);
  for (const w of ['Imran', 'werk']) assert.equal(demoWachtwoordDicht(w, { RTG_MAGNAAT_TEST: '1' }), false);
  for (const w of ['imran', 'Imran1', 'werken', '', undefined, null]) assert.equal(demoWachtwoordDicht(w, prod), false, String(w));
});

/* De opruiming na het laden, met een accountlaag die nog bezig is. */
test('de opruiming na het laden wacht een lopende accountwijziging af, en geeft andere fouten door', async t => {
  t.mock.method(console, 'warn', () => {}); t.mock.method(console, 'log', () => {});
  t.mock.method(require('../server/sso/koppelingen'), 'lijst', () => []); // hier is geen identiteitskluis open
  const fout = code => Object.assign(new Error(code), { code });
  const ruim = async (antwoorden, opties) => {
    const begin = () => [{ code: 'KIKUNOI', geseed: true }, { code: 'ECHT' }];
    const spoor = [], db = { writable: true, data: { suppliers: begin() } };
    const accounts = { findByLogin: naam => ({ [OWNER_EMAIL]: { id: 2 }, 'nora@rtg.example': { id: 3 } })[naam] || null,
      listStaff: code => code === 'KIKUNOI' ? [{ id: 9 }] : [], werkteBij: id => id === 3 ? ['KIKUNOI'] : [],
      deleteUser: id => spoor.push('account weg ' + id), sluitDemo: id => spoor.push('dicht ' + id), getMemberState: () => null, emailOf: () => OWNER_EMAIL, wachtVrij: async () => { spoor.push('wacht'); },
      deactivateStaffVanZaak: code => {
        const a = antwoorden.shift();
        if (a) { db.data.suppliers = begin(); throw fout(a); } // een mislukte vastlegging draait alles terug
        spoor.push('personeel ' + code); return 3;
      } };
    let e = null;
    try { await require('../server/kern/initdata/na-laden')({ db, save: () => spoor.push('save'), accounts, DEMO: false, ...opties }); } catch (x) { e = x.code; }
    return { spoor, e, zaken: db.data.suppliers.map(s => s.code) };
  };
  assert.deepEqual(await ruim([]), { spoor: ['dicht 2', 'personeel KIKUNOI', 'account weg 3', 'save'], e: null, zaken: ['ECHT'] },
    'de eigenaar eerst: wie halverwege uitvalt, begint opnieuw zolang er nog iets van de demo staat');
  const wachtte = await ruim(['PG_ACCOUNTS_BEZET', 'PG_ACCOUNTS_BEZET', '']);
  assert.deepEqual([wachtte.e, wachtte.zaken, wachtte.spoor.filter(s => s === 'wacht').length], [null, ['ECHT'], 2], 'bezet is geen fout maar even wachten');
  assert.equal((await ruim(['PG_ACCOUNTS_BEZET', 'PG_ACCOUNTS_BEZET', 'PG_ACCOUNTS_BEZET'], { pogingen: 3 })).e, 'PG_ACCOUNTS_BEZET', 'en niet eindeloos');
  assert.equal((await ruim(['IETS_ANDERS'])).e, 'IETS_ANDERS');
  assert.deepEqual((await ruim([], { DEMO: true })).spoor, [], 'in de demo blijft alles staan');
});

const staf = map => {
  const db = new DatabaseSync(path.join(map, 'rtg.db'), { readOnly: true });
  try { return db.prepare('SELECT count(*) n FROM supplier_staff WHERE active = 1').get().n; } finally { db.close(); }
};
const lokaal = { DATABASE_URL: '', PG_URL: '', REDIS_URL: '' };

test('eerst demo, dan productie: de demo is weg en dicht, een echt lid komt er nog in', () =>
  demoNaarProductie({ extra: lokaal, staf, later: 'Later-Gezet-In-De-Demo-1' }));

test('ook een demo met eigen wachtwoorden laat in een huis met een andere eigenaar niets open', () =>
  demoNaarProductie({ extra: lokaal, staf, demo: { DEMO_PASS: 'eigen-demo-1', DEMO_STAFF_PASS: 'eigen-ploeg-1' }, prod: { RTG_OWNER_EMAIL: 'directie@voorbeeld.test' } }));
