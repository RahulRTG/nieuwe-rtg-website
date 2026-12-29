'use strict';
/* De echte ledger-eigenaar, rijbanen en veegronde met expliciete query- en
   collectie-I/O-poorten. De poorten sturen alleen het tijdstip van voltooiing;
   zij bewijzen geen PostgreSQL-transactie, crashherstel of historische volledigheid. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const DATA = process.env.RTG_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-veeggeneratie-'));
process.env.TX_RAM_ORDERS = '2';
process.env.TX_KAP = '10';
process.env.TX_KOP = '0';
process.env.TX_VEEG_MS = '60000';
const { db } = require('../server/db/state');
const ledger = require('../server/db/tx/ledger');
const { NAMEN } = require('../server/db/tx/collecties');
const maakVeeg = require('../server/db/tx/vegen');
const beurt = () => new Promise(r => setImmediate(r));
const kopie = x => JSON.parse(JSON.stringify(x));
const order = (ref, status = 'nieuw') => ({ ref, status, customerKey: 'fixture-lid',
  supplierCode: 'fixture-zaak', total: 1, paid: false, at: '2030-01-01T10:00:00.000Z' });
const data = orders => Object.fromEntries(NAMEN.map(n => [n, n === 'orders' ? orders : []]));
function poort() { let open; return { wacht: new Promise(r => { open = r; }), open: () => open() }; }

function queryFixture(bijSchrijven = async () => {}) {
  const f = { schriften: [], schema: 0, gelezen: 0 };
  f.query = async (sql, params = []) => {
    if (sql.startsWith('CREATE ')) { f.schema++; return { rows: [] }; }
    if (sql === 'SELECT ver, weg FROM kv WHERE key=$1') return { rows: [{ ver: '1', weg: false }] };
    if (sql.startsWith('SELECT data FROM tx_ledger')) { f.gelezen++; return { rows: [] }; }
    if (sql.startsWith('INSERT INTO tx_ledger(')) {
      const rijen = [];
      for (let i = 0; i < params.length; i += 9) rijen.push({ soort: params[i], ref: params[i + 1], status: params[i + 5] });
      f.schriften.push(rijen);
      await bijSchrijven(rijen, f.schriften.length);
      return { rows: [] };
    }
    throw new Error('Onverwachte query in de expliciete I/O-fixture: ' + sql);
  };
  return f;
}

async function eigenaar(t, orders, kant = queryFixture(), poorten = []) {
  const taken = [], waarschuwingen = [];
  ledger.resetLedgerStart(); db.writable = true; db.data = data(orders);
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', (...args) => waarschuwingen.push(args.join(' ')));
  t.after(async () => {
    for (const p of poorten) p.open();
    await Promise.allSettled(taken);
    ledger.resetLedgerStart();
  });
  const volg = taak => { taken.push(taak); return taak; };
  const start = bron => volg((async () => { await ledger.initLedger(bron); await ledger.vensterTopUp(); })());
  const koppel = bewerkCollectie => ledger.wire({
    txStaartNa: (naam, grens) => (db.data[naam] || []).slice(grens),
    bewerkCollectie: bewerkCollectie || (async (naam, werk) => werk(db.data[naam]))
  });
  koppel(); await start(kant);
  return { kant, start, koppel, volg, waarschuwingen,
    poort: () => { const p = poort(); poorten.push(p); return p; } };
}

test('veeggeneratie: oude fysieke bulk loopt uit vóór nieuwe init en vult geen nieuwe bekend-set', async t => {
  const begonnen = poort(), hervat = poort();
  const oud = queryFixture(async () => { begonnen.open(); await hervat.wacht; });
  const f = await eigenaar(t, [order('gedeeld'), order('alleen-oud')], oud, [hervat]);
  const ronde = f.volg(ledger.txVeegNu()); await begonnen.wacht;
  assert.strictEqual(ledger.txVeegNu(), ronde, 'één observeerbare eigen ronde');
  ledger.resetLedgerStart(); db.data = data([order('gedeeld', 'actueel')]);
  const nieuw = queryFixture(), start = f.start(nieuw);
  try {
    await beurt();
    assert.equal(nieuw.schema, 0, 'geen nieuw schema terwijl de oude write nog loopt');
    assert.equal(ledger.ledgerStartKlaar(), false);
    assert.equal(db.data.orders[0].status, 'actueel');
  } finally { hervat.open(); await Promise.all([ronde, start]); }
  assert.equal(oud.schriften.length, 1, 'oude hete kop en volgende collecties worden niet meer geschreven');
  assert.equal(ledger.ledgerStartKlaar(), true);
  await f.volg(ledger.txVeegNu());
  assert.deepEqual(nieuw.schriften, [[{ soort: 'order', ref: 'gedeeld', status: 'actueel' }]],
    'de late oude bulk mag gedeeld niet als bekend bij de nieuwe bron markeren');
  assert.ok(f.waarschuwingen.some(m => m.includes('achterhaalde')));
});

test('veeggeneratie: uitgestelde rijbaan start na reset geen oude zet of bulk', async t => {
  const begonnen = poort(), hervat = poort();
  const oud = queryFixture(async () => { begonnen.open(); await hervat.wacht; });
  const f = await eigenaar(t, [order('baan', 'oude-ram')], oud, [hervat]);
  const eerste = f.volg(ledger.zet('orders', order('baan', 'al-fysiek'))); await begonnen.wacht;
  const tweede = f.volg(ledger.zet('orders', order('baan', 'nog-in-baan')));
  const ronde = f.volg(ledger.txVeegNu());
  ledger.resetLedgerStart(); db.data = data([order('baan', 'nieuwe-ram')]);
  const nieuw = queryFixture(), start = f.start(nieuw);
  try {
    await beurt();
    assert.equal(oud.schriften.length, 1);
    assert.equal(nieuw.schema, 0);
    assert.equal(ledger.ledgerStartKlaar(), false);
  } finally { hervat.open(); await Promise.all([eerste, tweede, ronde, start]); }
  assert.deepEqual(oud.schriften, [[{ soort: 'order', ref: 'baan', status: 'al-fysiek' }]],
    'werk dat alleen in de bestaande rijbaan wachtte bereikt de fysieke schrijver niet');
  await f.volg(ledger.txVeegNu());
  assert.deepEqual(nieuw.schriften, [[{ soort: 'order', ref: 'baan', status: 'nieuwe-ram' }]]);
});

test('veeggeneratie: vervangen RAM-wortel stopt de ronde ook zonder nieuwe startgeneratie', async t => {
  const begonnen = poort(), hervat = poort();
  const kant = queryFixture(async (_rijen, nummer) => { if (nummer === 1) { begonnen.open(); await hervat.wacht; } });
  const f = await eigenaar(t, [order('gedeeld'), order('alleen-oud')], kant, [hervat]);
  const ronde = f.volg(ledger.txVeegNu()); await begonnen.wacht;
  const generatie = ledger.ledgerStartGeneratie();
  db.data = data([order('gedeeld', 'nieuwe-wortel')]);
  hervat.open(); await ronde;
  assert.equal(ledger.ledgerStartGeneratie(), generatie);
  assert.equal(kant.schriften.length, 1);
  assert.equal(db.data.orders[0].status, 'nieuwe-wortel');
  await f.volg(ledger.txVeegNu());
  assert.deepEqual(kant.schriften[1], [{ soort: 'order', ref: 'gedeeld', status: 'nieuwe-wortel' }],
    'ook zonder reset vult de oude voltooiing geen bekend-set voor de vervangende wortel');
  assert.ok(f.waarschuwingen.some(m => m.includes('veegbron is vervangen')));
});

test('veeggeneratie: uitgestelde collectiecallback weigert na reset en nieuwe init wacht erop', async t => {
  const f = await eigenaar(t, [order('kop'), order('midden'), order('staart')]);
  const begonnen = f.poort(), hervat = f.poort(), oudeData = db.data;
  let callbackFout, nieuweCommits = 0;
  f.koppel(async (naam, werk) => {
    const verzameling = oudeData[naam]; begonnen.open(); await hervat.wacht;
    try { return werk(verzameling); } catch (e) { callbackFout = e; throw e; }
  });
  const ronde = f.volg(ledger.txVeegNu()); await begonnen.wacht;
  ledger.resetLedgerStart(); db.data = data(kopie(oudeData.orders));
  f.koppel(async (naam, werk) => { nieuweCommits++; return werk(db.data[naam]); });
  const nieuw = queryFixture(), start = f.start(nieuw);
  try {
    await beurt();
    assert.equal(nieuw.schema, 0);
    assert.equal(ledger.ledgerStartKlaar(), false);
  } finally { hervat.open(); await Promise.all([ronde, start]); }
  assert.equal(callbackFout?.code, 'TX_START_ACHTERHAALD');
  assert.equal(oudeData.orders.length, 3, 'de oude callback kapt ook de oude collectie niet alsnog');
  assert.equal(db.data.orders.length, 3);
  assert.equal(nieuweCommits, 0, 'de oude ronde mag geen nieuw bedrade collectiepoort gebruiken');
  assert.equal(ledger.ledgerStartKlaar(), true);
});

test('veeggeneratie: reeds begonnen collectiecommit eindigt vóór nieuwe init en raakt alleen oude bron', async t => {
  const f = await eigenaar(t, [order('kop'), order('midden'), order('staart')]);
  const begonnen = f.poort(), hervat = f.poort(), oudeData = db.data;
  let gecommit = false;
  f.koppel(async (naam, werk) => {
    // Expliciete transactie-I/O-fixture: callback vóór fysieke voltooiing,
    // publicatie op de bron die de collectiepoort bij binnenkomst vastlegde.
    const verzameling = kopie(oudeData[naam]), resultaat = werk(verzameling);
    begonnen.open(); await hervat.wacht;
    oudeData[naam] = verzameling; gecommit = true; return resultaat;
  });
  const ronde = f.volg(ledger.txVeegNu()); await begonnen.wacht;
  ledger.resetLedgerStart(); db.data = data([order('nieuw-1'), order('nieuw-2'), order('nieuw-3')]);
  const nieuw = queryFixture(), start = f.start(nieuw);
  try {
    await beurt();
    assert.equal(gecommit, false);
    assert.equal(nieuw.schema, 0, 'ook wachten wanneer de callback al is uitgevoerd');
    assert.equal(ledger.ledgerStartKlaar(), false);
  } finally { hervat.open(); await Promise.all([ronde, start]); }
  assert.equal(gecommit, true, 'een al begonnen fysieke write wordt niet als teruggedraaid voorgesteld');
  assert.deepEqual(oudeData.orders.map(o => o.ref), ['kop', 'midden']);
  assert.deepEqual(db.data.orders.map(o => o.ref), ['nieuw-1', 'nieuw-2', 'nieuw-3']);
  assert.equal(ledger.ledgerStartKlaar(), true);
});

test('veeggeneratie: topup van dezelfde bron wacht eveneens op een lopende rijwrite', async t => {
  const begonnen = poort(), hervat = poort();
  const kant = queryFixture(async () => { begonnen.open(); await hervat.wacht; });
  const f = await eigenaar(t, [order('lopende')], kant, [hervat]);
  const zet = f.volg(ledger.zet('orders', order('lopende'))); await begonnen.wacht;
  const gelezen = kant.gelezen, topup = f.volg(ledger.vensterTopUp());
  try {
    await beurt();
    assert.equal(kant.gelezen, gelezen, 'nog geen topup-lezing vóór fysieke voltooiing');
    assert.equal(ledger.ledgerStartKlaar(), false);
  } finally { hervat.open(); await Promise.all([zet, topup]); }
  assert.equal(kant.gelezen, gelezen, 'op PostgreSQL komt er niets uit het grootboek terug (server/db/tx/topup.js)');
  assert.equal(ledger.ledgerStartKlaar(), true);
});

for (const uitkomst of ['false', 'undefined', 'throw']) {
  test('veeggeneratie: bulk ' + uitkomst + ' verwijdert geen RAM-staart', async t => {
    const orders = [order('kop'), order('midden'), order('staart')];
    const bron = { writable: true, data: data(orders) }, waarschuwingen = [], schriften = [];
    let commits = 0;
    t.mock.method(console, 'warn', (...args) => waarschuwingen.push(args.join(' ')));
    const veeg = maakVeeg({ db: bron, actief: () => true,
      bindRonde: () => ({ controleer() {} }), TX_KAP: 10, TX_KOP: 0,
      txBekend: Object.fromEntries(NAMEN.map(n => [n, new Set(n === 'orders' ? orders.map(o => o.ref) : [])])),
      txLedgerBulk: async (_naam, items) => {
        if (!items.length) return true;
        schriften.push(kopie(items));
        if (uitkomst === 'throw') throw new Error('fixture: duurzame write mislukt');
        return uitkomst === 'false' ? false : undefined;
      },
      venster: () => ({ txStaartNa: (_naam, grens) => orders.slice(grens),
        bewerkCollectie: async (_naam, werk) => { commits++; return werk(orders); } })
    });
    await veeg();
    assert.deepEqual(schriften, [[order('staart')]], 'de staart bereikte werkelijk de opslagpoging');
    assert.equal(commits, 0);
    assert.deepEqual(orders.map(o => o.ref), ['kop', 'midden', 'staart']);
    assert.ok(waarschuwingen.some(m => m.includes('veegronde mislukt')));
  });
}

test('veeggeneratie: actuele duurzame ronde blijft via dezelfde collectiepoort afkappen', async t => {
  const f = await eigenaar(t, [order('kop'), order('midden'), order('staart')]);
  await f.volg(ledger.txVeegNu());
  assert.deepEqual(f.kant.schriften.map(rijen => rijen.map(r => r.ref)), [['kop', 'midden', 'staart'], ['staart']]);
  assert.deepEqual(db.data.orders.map(o => o.ref), ['kop', 'midden']);
  assert.deepEqual(f.waarschuwingen, []);
  assert.equal(ledger.ledgerStartKlaar(), true);
});

test.after(() => { ledger.resetLedgerStart(); fs.rmSync(DATA, { recursive: true, force: true }); });
