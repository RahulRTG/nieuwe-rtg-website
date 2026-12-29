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
    bindRonde: () => ({ controleer() {} }), // expliciete stabiele generatie in deze I/O-fixture
    txLedgerBulk: async (naam, items) => {
      geschreven.push({ naam, items: kopie(items) });
      await bijSchrijven(naam, items);
      for (const item of items) txBekend[naam].add(sleutelVan(naam, item));
      return true;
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
  // Expliciete KV-bronfixture, niet een productfallback voor ontbrekende metadata.
  const kant = { recent, collectieMeta: async () => ({ aanwezig: true, gewist: false, versie: '1' }) };
  const vul = maakTopup({ db, achter: () => kant,
    COLLECTIES: { [naam]: { ...COLLECTIES[naam], ramMax } }, NAMEN: [naam],
    TX_SOORT, sleutelVan, lees: rijen => rijen }); // al ontsloten bronrijen als I/O-fixture
  return { db, kant, meldingen, vul: () => vul({ warn: tekst => meldingen.push(tekst) }) };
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

/* Een lijst die achterloopt mist haar nieuwste rijen. Is een rij ouder dan wat er staat en ontbreekt zij, dan is zij
   met opzet weg: voorbij het venster gerold of gearchiveerd. */
test('topup van een andere collectie haalt alleen nieuwere rijen, begrensd, en neemt geen bekende ref dubbel op', async t => {
  t.mock.method(console, 'log', () => {});
  const dag = n => new Date(Date.now() - n * 86400000).toISOString();
  const huidig = { ref: 'O-huidig', at: dag(4), status: 'geserveerd' }, gevraagd = [];
  const ledger = [{ ref: 'O-3', at: dag(1) }, { ref: 'O-2', at: dag(2) }, { ...huidig, status: 'oud' }, { ref: 'O-weg', at: dag(5) }];
  const f = topupFixture('orders', [huidig], async (soort, limit, off) => { gevraagd.push([limit, off]); return ledger.slice(off, off + limit); });
  const verslag = await f.vul();
  assert.deepEqual(f.db.data.orders.map(o => o.ref), ['O-3', 'O-2', 'O-huidig']);
  assert.strictEqual(f.db.data.orders[2], huidig);
  assert.deepEqual(verslag.orders, { gelezen: 3, teruggezet: 2 });
  assert.deepEqual(gevraagd, [[3, 0]], 'nooit meer dan het venster groot is');
});

test('topup leest niets op PostgreSQL, en zegt dat voor elke collectie', async () => {
  let gelezen = 0;
  const f = topupFixture('orders', [], async () => { gelezen++; return [{ ref: 'O-1', at: new Date().toISOString() }]; });
  f.kant.naam = 'postgres';
  assert.deepEqual(await f.vul(), { orders: { gelezen: 0, teruggezet: 0 } });
  assert.equal(gelezen, 0); assert.deepEqual(f.db.data.orders, []);
});

for (const aanwezig of [true, false]) {
  test('topup behoudt beperkt herstel met ' + (aanwezig ? 'bestaande lege' : 'bewezen ontbrekende') + ' KV-rij', async t => {
    t.mock.method(console, 'log', () => {});
    const rij = boeking('B-beperkt-herstel');
    const f = topupFixture('boekingen', aanwezig ? [] : undefined, async () => [rij]);
    if (!aanwezig) delete f.db.data.boekingen;
    let metingen = 0;
    f.kant.collectieMeta = async () => {
      metingen++;
      return { aanwezig, gewist: false, versie: aanwezig ? '17' : null };
    };
    const verslag = await f.vul();
    assert.equal(metingen, 2, 'dezelfde geldige stand wordt vóór lezen en vóór publicatie gevraagd');
    assert.deepEqual(f.db.data.boekingen, [rij]);
    assert.deepEqual(verslag.boekingen, { gelezen: 1, teruggezet: 1 });
    assert.deepEqual(f.meldingen, []);
  });
}

test('topup maakt bij een bestaande grafsteen geen array en leest geen ledger', async () => {
  let gelezen = 0;
  const f = topupFixture('boekingen', undefined, async () => { gelezen++; return [boeking('B-gewist')]; });
  delete f.db.data.boekingen;
  f.kant.collectieMeta = async () => ({ aanwezig: true, gewist: true, versie: '18' });
  const verslag = await f.vul();
  assert.equal(gelezen, 0);
  assert.equal(Object.hasOwn(f.db.data, 'boekingen'), false, 'ook geen lege heraanmaak vóór de lezing');
  assert.deepEqual(verslag.boekingen, { gelezen: 0, teruggezet: 0, afgebroken: 'collectie-gewist' });
  assert.match(f.meldingen.join('\n'), /boekingen.*collectie-gewist/);
});

for (const [vorm, code, lezer] of [
  ['ontbrekende lezer', 'metadata-ontbreekt', null],
  ['falende lezer', 'metadata-onleesbaar', async () => { throw new Error('KV niet bereikbaar'); }],
  ['ontbrekende respons', 'metadata-ongeldig', async () => undefined],
  ['ongeldige wisstatus', 'metadata-ongeldig', async () => ({ aanwezig: true, gewist: 'false', versie: '2' })],
  ['ongeldige versie', 'metadata-ongeldig', async () => ({ aanwezig: true, gewist: false, versie: '-1' })],
  ['tegenstrijdige afwezigheid', 'metadata-ongeldig', async () => ({ aanwezig: false, gewist: true, versie: null })]
]) {
  test('topup breekt zichtbaar af vóór arrayaanmaak bij ' + vorm, async () => {
    let gelezen = 0;
    const f = topupFixture('boekingen', undefined, async () => { gelezen++; return [boeking('B-ledger')]; });
    delete f.db.data.boekingen;
    f.kant.collectieMeta = lezer;
    const verslag = await f.vul();
    assert.equal(gelezen, 0);
    assert.equal(Object.hasOwn(f.db.data, 'boekingen'), false);
    assert.deepEqual(verslag.boekingen, { gelezen: 0, teruggezet: 0, afgebroken: code });
    assert.match(f.meldingen.join('\n'), /boekingen.*afgebroken.*niets gepubliceerd/);
  });
}

for (const [vorm, begin, einde, code] of [
  ['gewist', { aanwezig: true, gewist: false, versie: '1' },
    { aanwezig: true, gewist: true, versie: '2' }, 'collectie-gewist'],
  ['andere versie', { aanwezig: true, gewist: false, versie: '1' },
    { aanwezig: true, gewist: false, versie: '2' }, 'collectieversie-gewijzigd'],
  ['nieuwe KV-rij', { aanwezig: false, gewist: false, versie: null },
    { aanwezig: true, gewist: false, versie: '1' }, 'collectieversie-gewijzigd'],
  ['verdwenen KV-rij', { aanwezig: true, gewist: false, versie: '1' },
    { aanwezig: false, gewist: false, versie: null }, 'collectieversie-gewijzigd'],
  ['onleesbare metadata', { aanwezig: true, gewist: false, versie: '1' },
    new Error('KV na lezen niet bereikbaar'), 'metadata-onleesbaar'],
  ['ongeldige metadata', { aanwezig: true, gewist: false, versie: '1' },
    {}, 'metadata-ongeldig']
]) {
  test('topup publiceert niets bij ' + vorm + ' tijdens ledger-await', async () => {
    const gestart = poort(), hervat = poort();
    const f = topupFixture('boekingen', undefined, async () => {
      gestart.open(); await hervat.wacht; return [boeking('B-oud')];
    });
    delete f.db.data.boekingen;
    let stand = begin;
    f.kant.collectieMeta = async () => { if (stand instanceof Error) throw stand; return stand; };
    const ronde = f.vul(); await gestart.wacht;
    stand = einde;
    hervat.open(); const verslag = await ronde;
    assert.equal(Object.hasOwn(f.db.data, 'boekingen'), false);
    assert.deepEqual(verslag.boekingen, { gelezen: 1, teruggezet: 0, afgebroken: code });
    assert.match(f.meldingen.join('\n'), /boekingen.*afgebroken.*niets gepubliceerd/);
  });
}

test.after(() => fs.rmSync(DATA, { recursive: true, force: true }));
