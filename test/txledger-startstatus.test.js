'use strict';
/* Lifecycle-eigenaar met expliciete schema/topup-I/O-fixtures. Echte SQLite-
   starts staan afzonderlijk; dit bewijst geen PG of historische volledigheid. */
const test = require('node:test');
const assert = require('node:assert/strict');
const maakStartstatus = require('../server/db/tx/startstatus');
const draai = () => new Promise(resolve => setImmediate(resolve));
function uitgesteld() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}
const klaarVerslag = () => ({ orders: { gelezen: 0, teruggezet: 0 }, boekingen: { gelezen: 1, teruggezet: 1 } });
function fixture(t, herstel = async () => klaarVerslag(), bron = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let veeg = 0;
  const status = maakStartstatus({ namen: ['orders', 'boekingen'], herstel,
    veeg: async () => { veeg++; }, veegMs: 10000, wachtOpSchrijvers: async () => {}, ...bron });
  t.after(() => status.reset());
  return { status, vegen: () => veeg };
}

test('ledgerstart wacht op schema én topup en deelt de lopende taken', async t => {
  const schema = uitgesteld(), topup = uitgesteld();
  let schemas = 0, aanvullingen = 0;
  const f = fixture(t, async () => { aanvullingen++; await topup.promise; return klaarVerslag(); });
  const maak = () => ({ schema: async () => { schemas++; await schema.promise; } });
  assert.equal(f.status.klaar(), false);
  const init = f.status.init(maak);
  assert.strictEqual(f.status.init(maak), init);
  t.mock.timers.tick(10000); await draai();
  assert.equal(schemas, 1); assert.equal(aanvullingen, 0); assert.equal(f.vegen(), 0);
  assert.equal(f.status.klaar(), false);
  schema.resolve(); await init;
  assert.equal(f.status.klaar(), false, 'een schema alleen opent de poort niet');
  const herstel = f.status.vul();
  assert.strictEqual(f.status.vul(), herstel);
  t.mock.timers.tick(10000); await draai();
  assert.equal(aanvullingen, 1); assert.equal(f.vegen(), 0);
  assert.equal(f.status.klaar(), false);
  topup.resolve(); await herstel;
  assert.equal(f.status.klaar(), true);
  t.mock.timers.tick(3000); await draai();
  assert.equal(f.vegen(), 1, 'de eerste eigen veegronde begint pas na topup');
});

test('ledgerstart geeft een schemafout door en kan daarna werkelijk opnieuw initialiseren', async t => {
  const f = fixture(t);
  let pogingen = 0;
  const fout = new Error('schema tijdelijk niet schrijfbaar');
  const maak = () => ({ schema: async () => { if (++pogingen === 1) throw fout; } });
  await assert.rejects(f.status.init(maak), e => e === fout);
  assert.equal(f.status.klaar(), false);
  assert.equal(f.status.achter(), null);
  t.mock.timers.tick(30000); await draai();
  assert.equal(f.vegen(), 0);
  await f.status.init(maak); await f.status.vul();
  assert.equal(pogingen, 2);
  assert.equal(f.status.klaar(), true);
});

for (const [vorm, verslag] of [
  ['ontbrekende collectie', { orders: { gelezen: 0, teruggezet: 0 } }],
  ['ongeldige telling', { ...klaarVerslag(), boekingen: { gelezen: 1, teruggezet: -1 } }],
  ['onleesbare metadata', { ...klaarVerslag(), boekingen: { gelezen: 0, teruggezet: 0, afgebroken: 'metadata-onleesbaar' } }],
  ['gewijzigde bron', { ...klaarVerslag(), boekingen: { gelezen: 1, teruggezet: 0, afgebroken: 'collectieversie-gewijzigd' } }],
  ['onbekende overslag', { ...klaarVerslag(), boekingen: { gelezen: 0, teruggezet: 0, afgebroken: 'nieuwe-reden' } }],
  ['grafsteen met publicatie', { ...klaarVerslag(), boekingen: { gelezen: 1, teruggezet: 1, afgebroken: 'collectie-gewist' } }]
]) {
  test('ledgerstart blijft dicht bij topupverslag: ' + vorm, async t => {
    const f = fixture(t, async () => verslag);
    await f.status.init(() => ({ schema: async () => {} }));
    await assert.rejects(f.status.vul(), { code: 'TX_TOPUP_ONVOLTOOID' });
    assert.equal(f.status.klaar(), false);
    t.mock.timers.tick(30000); await draai();
    assert.equal(f.vegen(), 0);
  });
}

test('ledgerstart accepteert alleen de gerespecteerde grafsteen als normale overslag', async t => {
  const verslag = { ...klaarVerslag(), boekingen: { gelezen: 0, teruggezet: 0, afgebroken: 'collectie-gewist' } };
  const f = fixture(t, async () => verslag);
  await f.status.init(() => ({ schema: async () => {} }));
  assert.strictEqual(await f.status.vul(), verslag);
  assert.equal(f.status.klaar(), true);
});

test('ledgerstart herkanst een topupfout zonder dubbele schema- of veegtaak', async t => {
  let schemas = 0, pogingen = 0;
  const f = fixture(t, async () => { if (++pogingen === 1) throw Error('ledger onleesbaar'); return klaarVerslag(); });
  const maak = () => ({ schema: async () => { schemas++; } });
  await f.status.init(maak);
  await assert.rejects(f.status.vul(), /ledger onleesbaar/);
  assert.equal(f.status.klaar(), false);
  await f.status.init(maak); await f.status.vul();
  assert.equal(schemas, 1); assert.equal(pogingen, 2);
  t.mock.timers.tick(3000); await draai();
  assert.equal(f.vegen(), 1);
  await f.status.vul(); // expliciete nieuwe herstelronde vervangt de timers
  t.mock.timers.tick(10000); await draai();
  assert.equal(f.vegen(), 3, 'precies één eerste ronde en één interval van de laatste topup');
});

test('ledgerstart van een oude schemageneratie kan de nieuwe bron niet vervangen of sluiten', async t => {
  const schema = uitgesteld(), oud = { schema: () => schema.promise };
  const nieuw = { schema: async () => {} }, f = fixture(t);
  const oudeTaak = f.status.init(() => oud);
  await draai();
  f.status.reset();
  await f.status.init(() => nieuw); await f.status.vul();
  const afwijzing = assert.rejects(oudeTaak, { code: 'TX_START_ACHTERHAALD' });
  schema.resolve(); await afwijzing;
  assert.strictEqual(f.status.achter(), nieuw);
  assert.equal(f.status.klaar(), true);
});

test('ledgerstart weigert oude topuppublicatie na load en behoudt de nieuwe gereedheid', async t => {
  const oudHerstel = uitgesteld();
  let gepubliceerd = false;
  const oud = { schema: async () => {} }, nieuw = { schema: async () => {} };
  const f = fixture(t, async (bron, controleer) => {
    if (bron === oud) { await oudHerstel.promise; controleer(); gepubliceerd = true; }
    return klaarVerslag();
  });
  await f.status.init(() => oud);
  const oudeTaak = f.status.vul(); await draai();
  f.status.reset();
  assert.equal(f.status.klaar(), false);
  await f.status.init(() => nieuw); await f.status.vul();
  const afwijzing = assert.rejects(oudeTaak, { code: 'TX_START_ACHTERHAALD' });
  oudHerstel.resolve(); await afwijzing;
  assert.equal(gepubliceerd, false);
  assert.equal(f.status.klaar(), true);
  t.mock.timers.tick(3000); await draai();
  assert.equal(f.vegen(), 1, 'alleen de actuele generatie heeft een eerste veegtaak');
});

test('ledgerstart reset sluit gereedheid en ruimt beide eigen timers op', async t => {
  const f = fixture(t);
  await f.status.init(() => ({ schema: async () => {} })); await f.status.vul();
  f.status.reset();
  assert.equal(f.status.klaar(), false);
  await assert.rejects(f.status.vul(), { code: 'TX_START_ONTBREEKT' });
  t.mock.timers.tick(30000); await draai();
  assert.equal(f.vegen(), 0);
});

test('een laat topupresultaat opent ook zonder publicatie de volgende laadgeneratie niet', async t => {
  const topup = uitgesteld(), f = fixture(t, () => topup.promise);
  await f.status.init(() => ({ schema: async () => {} }));
  const oudeTaak = f.status.vul(); await draai();
  f.status.reset();
  const afwijzing = assert.rejects(oudeTaak, { code: 'TX_START_ACHTERHAALD' });
  topup.resolve(klaarVerslag()); await afwijzing;
  assert.equal(f.status.klaar(), false);
  assert.equal(f.status.achter(), null);
  t.mock.timers.tick(30000); await draai();
  assert.equal(f.vegen(), 0);
});

test('ledgerstart beoordeelt de bron na beide drains en opent pas na de tweede beoordeling', async t => {
  const volgorde = [], laatsteDrain = uitgesteld(); let drains = 0;
  const f = fixture(t, async () => { volgorde.push('topup'); return klaarVerslag(); }, {
    wachtOpSchrijvers: async () => { volgorde.push('drain'); if (++drains === 3) await laatsteDrain.promise; },
    beoordeelBron: () => { volgorde.push('voor'); return {
      controleer() {}, bevestig() { volgorde.push('na'); assert.equal(f.status.klaar(), false); }
    }; }
  });
  await f.status.init(() => ({ schema: async () => {} })); volgorde.length = 0;
  const taak = f.status.vul(); await draai();
  assert.deepEqual(volgorde, ['drain', 'voor', 'topup', 'drain']);
  assert.equal(f.status.klaar(), false); assert.equal(f.vegen(), 0);
  laatsteDrain.resolve(); await taak;
  assert.deepEqual(volgorde, ['drain', 'voor', 'topup', 'drain', 'na']);
  assert.equal(f.status.klaar(), true);
});

for (const fase of ['voor', 'na']) {
  test('ledgerstart houdt dicht bij bronweigering ' + fase + ' topup', async t => {
    let topups = 0;
    const afwijzing = new Error('onverklaarde boekingenbron');
    const f = fixture(t, async () => { topups++; return klaarVerslag(); }, {
      beoordeelBron: () => {
        if (fase === 'voor') throw afwijzing;
        return { controleer() {}, bevestig() { throw afwijzing; } };
      }
    });
    await f.status.init(() => ({ schema: async () => {} }));
    await assert.rejects(f.status.vul(), e => e === afwijzing);
    assert.equal(topups, fase === 'voor' ? 0 : 1);
    assert.equal(f.status.klaar(), false);
    t.mock.timers.tick(30000); await draai(); assert.equal(f.vegen(), 0);
  });
}

test('ledgerstart bevestigt een oude bron niet na reset tijdens de laatste drain', async t => {
  const wacht = uitgesteld(); let drains = 0, bevestigd = 0;
  const f = fixture(t, async () => klaarVerslag(), {
    wachtOpSchrijvers: async () => { if (++drains === 3) await wacht.promise; },
    beoordeelBron: () => ({ controleer() {}, bevestig() { bevestigd++; } })
  });
  await f.status.init(() => ({ schema: async () => {} }));
  const taak = f.status.vul(); await draai(); f.status.reset();
  const weigering = assert.rejects(taak, { code: 'TX_START_ACHTERHAALD' });
  wacht.resolve(); await weigering;
  assert.equal(bevestigd, 0); assert.equal(f.status.klaar(), false);
});

for (const wijziging of ['wortel', 'inhoud', 'kv-versie', 'ledgerref']) {
  test('ledgerstart bindt echte beoordelingslogica aan ' + wijziging + ' tijdens fixture-topup', async t => {
    // Alleen lifecycle/I/O-montage: fysieke SQLite staat in txboekingen-bron.
    const maakBinding = require('../server/db/tx/boekingenbron');
    const db = { data: { boekingen: [{ ref: 'A', status: 'bevestigd' }] } };
    let kv = { val: JSON.stringify(db.data.boekingen), ver: 1, deleted: 0 };
    const rijen = [{ ref: 'A', data: JSON.stringify({ ref: 'A', status: 'aangevraagd' }) }];
    const achter = { schema: async () => {}, beoordeelBoekingenBron: fn => fn({ ...kv }, rijen) };
    const f = fixture(t, async () => {
      if (wijziging === 'wortel') db.data = { ...db.data };
      if (wijziging === 'inhoud') db.data.boekingen[0].status = 'gewijzigd';
      if (wijziging === 'kv-versie') kv = { ...kv, ver: 2 };
      if (wijziging === 'ledgerref') rijen.push({ ref: 'B', data: '{"ref":"B"}' });
      return klaarVerslag();
    }, { beoordeelBron: (bron, controleer) => maakBinding({ db, achter: bron, controleer }) });
    await f.status.init(() => achter);
    await assert.rejects(f.status.vul(), { code: 'TX_BOEKINGEN_BRON_ONZEKER' });
    assert.equal(f.status.klaar(), false);
    t.mock.timers.tick(30000); await draai(); assert.equal(f.vegen(), 0);
  });
}
