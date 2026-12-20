'use strict';
/* Gerichte bronfixtures voor de echte tx-planner, veegronde en topup. Alleen de
   ledger-I/O en collectiepoort zijn expliciete fixturegrenzen; dit is geen
   SQLite-, PostgreSQL-, crash- of volledige bootproef. Die opslagbewijzen staan
   in txledger-* en boeking-opslag. Alle geladen boekingen blijven beschermd,
   zonder verzonnen eindstatus; oude niet-geladen ledger-rijen vallen erbuiten. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const DATA = process.env.RTG_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-txbehoud-'));
process.env.TX_RAM_ORDERS = '2';
process.env.TX_RAM_BOEKINGEN = '2';
const { COLLECTIES, NAMEN, TX_SOORT, sleutelVan } = require('../server/db/tx/collecties');
const { veegplan } = require('../server/db/tx/rij');
const maakVeeg = require('../server/db/tx/vegen');
const maakTopup = require('../server/db/tx/topup');
const kopie = x => JSON.parse(JSON.stringify(x));
const boeking = (ref, status = 'bevestigd') => ({ ref, status, paid: false,
  supplierCode: 'VAK', customerKey: 'lid:' + ref, wanneer: '2030-01-03 09:00',
  service: { id: 'uur', duurMin: 60 }, at: '2026-12-20T08:00:00.000Z' });
const poort = () => { let open; return { wacht: new Promise(r => { open = r; }), open: () => open() }; };

function veegFixture(data, bijSchrijven = async () => {}) {
  const db = { writable: true, data }, geschreven = [], verwijderd = [];
  const txBekend = Object.fromEntries(NAMEN.map(n => [n, new Set()]));
  const veeg = maakVeeg({ db, actief: () => true, txBekend, TX_KAP: 10, TX_KOP: 1,
    txLedgerBulk: async (naam, items) => {
      geschreven.push({ naam, items: kopie(items) });
      await bijSchrijven(naam, items);
      for (const item of items) txBekend[naam].add(sleutelVan(naam, item));
    },
    venster: () => ({
      txStaartNa: (naam, grens) => (db.data[naam] || []).slice(grens),
      bewerkCollectie: async (naam, verwijder) => {
        verwijderd.push(naam); return verwijder(db.data[naam]);
      }
    })
  });
  return { db, veeg, geschreven, verwijderd };
}

function topupFixture(naam, geladen, recent, ramMax = 3) {
  const db = { data: { [naam]: geladen } }, meldingen = [];
  const vul = maakTopup({ db, achter: () => ({ recent }),
    COLLECTIES: { [naam]: { ...COLLECTIES[naam], ramMax } }, NAMEN: [naam],
    TX_SOORT, sleutelVan, lees: rijen => rijen }); // al ontsloten bronrijen als I/O-fixture
  return { db, meldingen, vul: () => vul({ warn: tekst => meldingen.push(tekst) }) };
}

test('geladen boekingen krijgen ook bij afgerond, geweigerd of onbekend geen veegplan', () => {
  const rijen = ['bevestigd', 'wacht-op-betaling', 'lopend', 'afgerond', 'geweigerd', 'onbekend']
    .map((status, i) => boeking('B-' + i, status));
  rijen.push({ ...boeking('B-0'), paid: true }); // dezelfde ref blijft eveneens geladen
  const voor = kopie(rijen), plan = veegplan('boekingen', rijen, rijen);
  assert.deepEqual(plan.items, []);
  assert.equal(plan.verwijder(rijen), 0);
  assert.deepEqual(rijen, voor);
});

test('verwijderen beoordeelt het behoudcontract opnieuw na een eerder gemaakt plan', () => {
  const rijen = [boeking('B-plan')];
  const origineel = COLLECTIES.boekingen.behoudGeladen;
  try {
    // Expliciete contractfixture: plan vóór bescherming, commit erna.
    COLLECTIES.boekingen.behoudGeladen = false;
    const plan = veegplan('boekingen', rijen, rijen);
    assert.equal(plan.items.length, 1, 'de fixture maakt werkelijk een verwijderplan');
    COLLECTIES.boekingen.behoudGeladen = true;
    assert.equal(plan.verwijder(rijen), 0);
    assert.equal(rijen[0].ref, 'B-plan');
  } finally { COLLECTIES.boekingen.behoudGeladen = origineel; }
});

test('veegronde schrijft boekingen nog naar ledger maar verwijdert geen geladen rij', async t => {
  t.mock.method(console, 'log', () => {});
  const rijen = [boeking('B-1'), boeking('B-2', 'afgerond'), boeking('B-3', 'onbekend')];
  const gestart = poort(), hervat = poort();
  let gepauzeerd = false;
  const f = veegFixture({ boekingen: rijen, orders: [1, 2, 3, 4].map(i => ({ ref: 'O-' + i })) },
    async naam => {
      if (naam === 'boekingen' && !gepauzeerd) { gepauzeerd = true; gestart.open(); await hervat.wacht; }
    });
  const ronde = f.veeg(); await gestart.wacht;
  const actueel = [boeking('B-later'), ...rijen];
  actueel[1].paid = true;
  f.db.data.boekingen = actueel;
  hervat.open(); await ronde;
  assert.strictEqual(f.db.data.boekingen, actueel);
  assert.deepEqual(actueel.map(b => b.ref), ['B-later', 'B-1', 'B-2', 'B-3']);
  assert.equal(actueel[1].paid, true);
  assert.ok(f.geschreven.some(s => s.naam === 'boekingen' && s.items.some(b => b.ref === 'B-3')),
    'behoud schakelt de bestaande backfill niet uit');
  assert.equal(f.verwijderd.includes('boekingen'), false);
  assert.equal(f.db.data.orders.length, 2, 'de andere collectie houdt haar bestaande venster');
  assert.deepEqual(f.verwijderd, ['orders']);
});

test('veegronde gebruikt na await het actuele venster voor dubbele refs van andere collecties', async () => {
  const oud = { ref: 'dubbel', status: 'oud' }, nieuw = { ref: 'dubbel', status: 'nieuw' };
  const gestart = poort(), hervat = poort();
  let gepauzeerd = false;
  const f = veegFixture({ orders: [{ ref: 'voorheen' }, { ref: 'midden' }, oud] }, async naam => {
    if (naam === 'orders' && !gepauzeerd) { gepauzeerd = true; gestart.open(); await hervat.wacht; }
  });
  const ronde = f.veeg(); await gestart.wacht;
  const actueel = [nieuw, { ref: 'midden' }, oud];
  f.db.data.orders = actueel;
  hervat.open(); await ronde;
  assert.strictEqual(f.db.data.orders, actueel);
  assert.deepEqual(actueel, [nieuw, { ref: 'midden' }, oud]);
  assert.deepEqual(f.verwijderd, [], 'de oude dubbel mag niet over de actuele kop worden gearchiveerd');
});

test('ander veegplan behoudt fingerprint en aantal bij wijziging en een later toegevoegde dubbel', () => {
  const gelijk = { ref: 'dubbel', status: 'klaar' }, gewijzigd = { ref: 'gewijzigd', status: 'klaar' };
  const rijen = [gelijk, { ...gelijk }, gewijzigd];
  const plan = veegplan('orders', rijen, rijen);
  rijen.unshift({ ...gelijk });
  gewijzigd.status = 'opnieuw-in-behandeling';
  assert.equal(plan.verwijder(rijen), 2);
  assert.deepEqual(rijen, [gelijk, gewijzigd], 'latere dubbel en gewijzigde rij blijven staan');
});

test('topup laat een al geladen boekingenvenster boven ramMax intact', async () => {
  const rijen = [boeking('B-1'), boeking('B-2'), boeking('B-3'), boeking('B-4')];
  let gelezen = 0;
  const f = topupFixture('boekingen', rijen, async () => { gelezen++; return []; });
  const verslag = await f.vul();
  assert.strictEqual(f.db.data.boekingen, rijen);
  assert.equal(rijen.length, 4);
  assert.equal(gelezen, 0, 'dit bewijst geen herstel van oude niet-geladen rijen');
  assert.deepEqual(verslag.boekingen, { gelezen: 0, teruggezet: 0 });
});

test('topup vult een ongewijzigd boekingenvenster aan zonder bestaande rij te vervangen', async t => {
  t.mock.method(console, 'log', () => {});
  const actueel = { ...boeking('B-huidig'), paid: true };
  const ouder = { ...boeking('B-ouder'), at: '2026-12-19T08:00:00.000Z' };
  const f = topupFixture('boekingen', [actueel], async () => [{ ...actueel, paid: false }, ouder]);
  const verslag = await f.vul();
  assert.deepEqual(f.db.data.boekingen.map(b => b.ref), ['B-huidig', 'B-ouder']);
  assert.strictEqual(f.db.data.boekingen[0], actueel);
  assert.equal(actueel.paid, true);
  assert.deepEqual(verslag.boekingen, { gelezen: 2, teruggezet: 1 });
  assert.deepEqual(f.meldingen, []);
});

for (const vorm of ['vervangen', 'toegevoegd', 'inhoud-gewijzigd']) {
  test('topup breekt zichtbaar af bij boekingenvenster ' + vorm + ' tijdens await', async () => {
    const rijen = [boeking('B-huidig')], gestart = poort(), hervat = poort();
    const f = topupFixture('boekingen', rijen, async () => {
      gestart.open(); await hervat.wacht; return [boeking('B-ledger')];
    });
    const ronde = f.vul(); await gestart.wacht;
    if (vorm === 'vervangen') f.db.data.boekingen = [boeking('B-vervanging')];
    else if (vorm === 'toegevoegd') rijen.unshift(boeking('B-later'));
    else rijen[0].service.duurMin = 120;
    const actueel = f.db.data.boekingen, voor = kopie(actueel);
    hervat.open(); const verslag = await ronde;
    assert.strictEqual(f.db.data.boekingen, actueel, 'geen publicatie over de actuele collectie');
    assert.deepEqual(actueel, voor, 'ook geen gedeeltelijke topup');
    assert.deepEqual(verslag.boekingen, { gelezen: 1, teruggezet: 0, afgebroken: 'venster-gewijzigd' });
    assert.ok(f.meldingen.some(m => m.includes('boekingen') && m.includes('afgebroken')));
  });
}

test('topup van een andere collectie blijft begrensd en neemt geen bekende ref dubbel op', async t => {
  t.mock.method(console, 'log', () => {});
  const huidig = { ref: 'O-huidig', at: '2026-12-20', status: 'geserveerd' };
  const f = topupFixture('orders', [huidig], async (soort, limit) => [
    { ...huidig, status: 'oud' }, { ref: 'O-2', at: '2026-12-19' },
    { ref: 'O-3', at: '2026-12-18' }, { ref: 'O-buiten', at: '2026-12-17' }
  ].slice(0, limit));
  const verslag = await f.vul();
  assert.deepEqual(f.db.data.orders.map(o => o.ref), ['O-huidig', 'O-2', 'O-3']);
  assert.strictEqual(f.db.data.orders[0], huidig);
  assert.equal(verslag.orders.teruggezet, 2);
});

test.after(() => fs.rmSync(DATA, { recursive: true, force: true }));
