'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { maakContracten } = require('../server/kern/payroll/contracten');
const maakOpslag = require('../server/kern/payroll/opslag');
const { startServer, stopNet, opstartGeduld } = require('./helper');
const versie = extra => ({ vanaf: '2026-01-01', soort: 'vast', uurloonCenten: 1800, urenPerWeek: 32, ...extra });
function wereld() {
  const db = { data: {} }; let saves = 0;
  const contracten = maakContracten({ opslag: maakOpslag({ db }), save() { saves++; }, nu: () => '2026-01-01T12:00:00.000Z' });
  return { db, contracten, saves: () => saves };
}

for (const [naam, wijziging] of [
  ['februari heeft geen dertigste', { vanaf: '2026-02-30' }],
  ['een gewone jaargang heeft geen schrikkeldag', { vanaf: '2026-02-29' }],
  ['een eeuw is niet vanzelf een schrikkeljaar', { vanaf: '2100-02-29' }],
  ['maand dertien bestaat niet', { vanaf: '2026-13-01' }],
  ['dag nul bestaat niet', { vanaf: '2026-01-00' }],
  ['ook de einddatum moet bestaan', { tot: '2026-04-31' }],
  ['ongeldige tekst wordt geen aantal contracturen', { urenPerWeek: Number('geen getal') }],
  ['oneindige uren zijn geen contractomvang', { urenPerWeek: Infinity }]
]) test(naam + ': weigering laat de bestaande geschiedenis ongemoeid', () => {
  const w = wereld();
  assert.equal(w.contracten.leg('MERIDIAAN', 99, versie(), 'Manager').ok, true);
  const before = JSON.stringify(w.db.data), saves = w.saves();
  const r = w.contracten.leg('MERIDIAAN', 99, versie(wijziging), 'Manager');
  assert.equal(r.status, 422, 'ongeldige contractinvoer wordt vóór opslag geweigerd');
  assert.equal(JSON.stringify(w.db.data), before, 'geen onbruikbare versie toegevoegd');
  assert.equal(w.saves(), saves, 'geen save voor afgekeurde invoer');
});

test('bestaande schrikkeldagen, deeluren en optionele omvang blijven bruikbaar', () => {
  for (const vanaf of ['2000-02-29', '2024-02-29', '2026-02-28']) {
    for (const urenPerWeek of [null, 0, 7.5, 80]) {
      const w = wereld(), v = versie({ vanaf, urenPerWeek });
      assert.equal(w.contracten.leg('MERIDIAAN', 99, v, 'Manager').ok, true);
      assert.equal(w.contracten.opDatum('MERIDIAAN', 99, vanaf).urenPerWeek, urenPerWeek);
    }
  }
});

test('een niet-bestaande peildag levert geen geldend contract op', () => {
  const w = wereld(); w.contracten.leg('MERIDIAAN', 99, versie(), 'Manager');
  assert.equal(w.contracten.opDatum('MERIDIAAN', 99, '2026-02-30'), null);
  assert.equal(w.contracten.opDatum('MERIDIAAN', 99, '2026-02-28').uurloonCenten, 1800);
});

test('echte werkgever- en kantoorroute weigeren onmogelijke datums en teksturen zonder nieuwe versie',
  { timeout: opstartGeduld().ms + 150000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-contractinvoer-'));
  const code = 'CONTRACTINVOER-LOKALE-PROEF'; let srv;
  try {
    srv = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '', OFFICE_CODE: code, RTG_AI_UIT: '1',
      RTG_EXTERNE_AI_UIT: '1', DATABASE_URL: '', PG_URL: '', RTG_STORE: 'sqlite' } });
    const post = async (route, body, token) => {
      const r = await fetch(srv.base + route, { method: 'POST',
        signal: AbortSignal.any([t.signal, AbortSignal.timeout(15000)]),
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify(body) });
      return { status: r.status, body: await r.json() };
    };
    const office = (await post('/api/office/login', { code })).body.token;
    const manager = (await post('/api/supplier/login', { code: 'MERIDIAAN', staffId: 99, pin: '1234' })).body.token;
    assert.ok(office); assert.ok(manager);
    const history = () => post('/api/supplier/payroll/contracten', { staffId: 99 }, manager);
    const before = await history(); assert.equal(before.status, 200);
    for (const [kant, token] of [['supplier', manager], ['office', office]]) {
      for (const invoer of [{ vanaf: '2026-02-30' }, { tot: '2026-04-31' }, { urenPerWeek: 'geen getal' }]) {
        await t.test(kant + ': ' + JSON.stringify(invoer), async () => {
          const r = await post('/api/' + kant + '/payroll/contract',
            { code: 'MERIDIAAN', staffId: 99, ...versie(invoer) }, token);
          assert.equal(r.status, 422, 'ongeldige contractinvoer wordt vóór opslag geweigerd');
          assert.deepEqual((await history()).body.contracten, before.body.contracten);
        });
      }
    }
    const valid = await post('/api/supplier/payroll/contract',
      { staffId: 99, ...versie({ vanaf: '2024-02-29', urenPerWeek: 7.5 }) }, manager);
    assert.equal(valid.status, 200);
    assert.ok(Object.values((await history()).body.contracten).flat().some(v => v.vanaf === '2024-02-29' && v.urenPerWeek === 7.5));
  } finally {
    if (srv) await stopNet(srv.child);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('lege contractlezingen maken geen collectie of versie aan', () => {
  const w = wereld();
  const leesLeeg = () => {
    assert.deepEqual(w.contracten.geschiedenis('MERIDIAAN', 99), []);
    assert.deepEqual(w.contracten.nummersVan('MERIDIAAN', 99), []);
    assert.equal(w.contracten.opDatum('MERIDIAAN', 99, '2026-01-01'), null);
  };
  leesLeeg();
  assert.deepEqual(w.db.data, {}, 'contract lezen verandert geen opslag');
  assert.equal(w.saves(), 0);
  w.contracten.leg('ANDER', 7, versie(), 'Manager');
  const before = JSON.stringify(w.db.data);
  leesLeeg();
  assert.equal(JSON.stringify(w.db.data), before, 'lezen voegt ook geen lege rij toe aan een bestaande collectie');
  assert.equal(w.saves(), 1);
});
