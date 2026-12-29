/* BEWIJS: twee echte SQLite-processen delen alleen hun tijdelijke store.db.
   IPC houdt beide caches aantoonbaar achterlopend vóór schrijven. Echte
   factuur- en creditnota-eigenaars; geen PG- of mixed-workerproductieclaim. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { start, draai } = require('./lib/factuur-herstelkind');
function plek(t) { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-factuurteller-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; }
async function twee(d, a, b) {
  const links = start(d, a.actie, a.invoer), rechts = start(d, b.actie, b.invoer);
  const gelezen = await Promise.all([links.wacht('gelezen'), rechts.wacht('gelezen')]);
  links.p.send('ga'); rechts.p.send('ga');
  const uit = await Promise.all([links.klaar, rechts.klaar]);
  for (const r of uit) assert.equal(r.code, 0, r.fouten + r.uitvoer);
  return { gelezen, uit: uit.map(r => r.berichten.find(b => b.soort === 'klaar').uit) };
}
test('Factuurteller: twee achterlopende workers maken verschillende volledige nummers', { timeout: 30000 }, async t => {
  const d = plek(t); await draai(d, 'seed');
  const r = await twee(d, { actie: 'wacht-boek', invoer: { ref: 'HAND-A' } }, { actie: 'wacht-boek', invoer: { ref: 'HAND-B' } });
  assert.deepEqual(r.gelezen.map(x => x.stand.teller), [0, 0]);
  r.uit.forEach(x => assert.equal(x.antwoord.ok, true));
  const vast = (await draai(d, 'lees')).na;
  assert.equal(vast.teller, 2); assert.equal(vast.facturen.length, 2);
  assert.equal(new Set(vast.facturen.map(f => f.nummer)).size, 2);
  assert.deepEqual(vast.facturen.map(f => f.ref).sort(), ['HAND-A', 'HAND-B']);
});
test('Factuurteller: twee herstelworkers delen dezelfde betaalontvangst en factuur', { timeout: 30000 }, async t => {
  const d = plek(t); await draai(d, 'seed');
  const crash = await start(d, 'pay', { grens: 'voor-factuurcommit' }).klaar; assert.equal(crash.signal, 'SIGKILL');
  const r = await twee(d, { actie: 'wacht-herstel' }, { actie: 'wacht-herstel' });
  assert.deepEqual(r.gelezen.map(x => x.stand.teller), [0, 0]);
  r.uit.forEach(x => { assert.equal(x.antwoord.ok, true); assert.equal(x.payAanroepen, 0); assert.equal(x.meldingen, 0); });
  assert.equal(r.uit[0].antwoord.factuur.id, r.uit[1].antwoord.factuur.id);
  const vast = (await draai(d, 'lees')).na;
  assert.equal(vast.teller, 1); assert.equal(vast.facturen.length, 1);
  assert.equal(vast.receipt.factuur.id, vast.facturen[0].id);
});
test('Factuurteller: gewone factuur en creditnota delen de fysieke reeks', { timeout: 30000 }, async t => {
  const d = plek(t); await draai(d, 'seed'); await draai(d, 'boek', { ref: 'HAND' });
  const r = await twee(d, { actie: 'wacht-boek', invoer: { ref: 'ANDER' } }, { actie: 'wacht-credit', invoer: { ref: 'HAND' } });
  assert.deepEqual(r.gelezen.map(x => x.stand.teller), [1, 1]);
  r.uit.forEach(x => assert.equal(x.antwoord.ok, true));
  const vast = (await draai(d, 'lees')).na;
  assert.equal(vast.teller, 3); assert.equal(new Set(vast.facturen.map(f => f.nummer)).size, 3);
  const credit = vast.facturen.find(f => f.documentSoort === 'creditnota');
  assert.equal(credit.totaal, -1); assert.equal(credit.creditVan.id, vast.facturen.find(f => f.ref === 'HAND' && f.documentSoort !== 'creditnota').id);
});
for (const variant of [{ waarde: '0' }, { waarde: -1 }, { waarde: 1.5 }, { waarde: 0 }, { wis: true }, { waarde: 1, grafsteen: true }])
  test('Factuurteller: ongeldige of ontbrekende teller laat betaald bewijs intact ' + JSON.stringify(variant), { timeout: 30000 }, async t => {
    const d = plek(t); await draai(d, 'seed'); const a = await draai(d, 'pay');
    await draai(d, 'corrupt', variant);
    const r = await draai(d, 'herstel'); assert.equal(r.antwoord.factuurOpen, true);
    assert.deepEqual(r.na.facturen, a.na.facturen);
    assert.deepEqual(r.na.receipt, a.na.receipt); assert.deepEqual(r.na.saldi, a.na.saldi);
    assert.deepEqual(r.na.boekingen, a.na.boekingen); assert.equal(r.payAanroepen, 0);
  });
test('Factuurteller: alleen lezen initialiseert ook een beschadigde teller niet', () => {
  const { maakFacturatie } = require('../server/kern/facturatie');
  for (const data of [{}, { facturen: [], factuurTeller: 'oud' }, { facturen: null, factuurTeller: -2 }]) {
    const voor = JSON.stringify(data);
    const f = maakFacturatie({ db: { data }, save() { assert.fail('leesroute schrijft'); }, crypto: require('node:crypto'), findSupplier: () => null });
    f.voorLid('k'); f.voorSupplier('s'); f.vind('mist');
    assert.equal(JSON.stringify(data), voor);
  }
});
test('Factuurteller: lokale onbevestigde nummering wordt niet als allocatie samengevoegd', { timeout: 30000 }, async t => {
  const d = plek(t); await draai(d, 'seed'); const a = await draai(d, 'boek');
  const r = await draai(d, 'dirty-teller');
  assert.equal(r.antwoord.code, 'COLLECTIE_TELLER_CONFLICT');
  assert.deepEqual(r.na, a.na, 'fysieke teller en facturen zijn ongewijzigd');
});
test('Factuurteller: ontvangstgebonden retentie weigert vóór nummering of opslag', async () => {
  const laatste = { id: 'gebonden', ontvangstBinding: { soort: 'boeking', ref: 'B', opdracht: 'vast' } };
  const db = { writable: true, data: { suppliers: [], facturen: [...Array.from({ length: 99999 }, (_, i) => ({ id: 'F' + i })), laatste], factuurTeller: 100000 } };
  let saves = 0;
  // Gecontroleerde JSON-commitfixture voor de retentiegrens; de fysieke
  // SQLite-proeven hierboven bewijzen de database- en workergrens afzonderlijk.
  const poort = require('../server/db/collectie-bewerken')({ store: 'json', db,
    save() { saves++; }, saveDuurzaam() { saves++; return { duurzaam: true }; } });
  const f = require('../server/kern/facturatie').maakFacturatie({ db, save() {}, crypto: require('node:crypto'),
    findSupplier: () => null, bewerkCollectie: poort });
  const r = await f.boek({ totaal: 10, btw: 21, ref: 'nieuw' });
  assert.equal(r.status, 429); assert.equal(saves, 0); assert.equal(db.data.factuurTeller, 100000);
  assert.equal(db.data.facturen.length, 100000); assert.equal(db.data.facturen.at(-1), laatste);
});
test('Factuurteller: gezag wordt opnieuw getoetst na wachten; gebonden motor verloopt met callback', async () => {
  const db = { writable: true, data: { suppliers: [], facturen: [], factuurTeller: 0 } };
  let doorgaan, geldig = true, begonnen;
  const wacht = new Promise(resolve => { doorgaan = resolve; });
  const bijSlot = new Promise(resolve => { begonnen = resolve; });
  const echt = require('../server/db/collectie-bewerken')({ store: 'json', db, save() {}, saveDuurzaam: () => ({ duurzaam: true }) });
  const f = require('../server/kern/facturatie').maakFacturatie({ db, save() {}, crypto: require('node:crypto'),
    findSupplier: () => null, bewerkCollectie: async (...args) => { begonnen(); await wacht; return echt(...args); } });
  const pending = f.boek({ totaal: 10, btw: 21 }, { actueel: () => geldig });
  await bijSlot; geldig = false; doorgaan();
  assert.equal((await pending).status, 403); assert.equal(db.data.factuurTeller, 0);
  assert.equal(db.data.facturen.length, 0);
  let gebonden;
  const r = await f.metCollecties({}, {}, (w, m) => { gebonden = m; return { ok: true }; });
  assert.equal(r.ok, true);
  assert.equal(gebonden.boekInBundel({ totaal: 10 }).uit.status, 503);
  assert.equal(gebonden.crediteerInBundel({}).status, 503);
  assert.equal(db.data.factuurTeller, 0);
});
test('Lidfactuur: kassaverkoop wacht haar boncommit en daarna de factuurpoging af', async () => {
  // Echte route/helper, gecontroleerde kassa-bundel en factuurpoort: ordering,
  // geen echte Pay, fysieke opslag of idempotentiecrashbewijs.
  const routes = new Map(), db = { data: { posSales: {} } };
  let bonVast = false, begonnen, hervat, antwoord, oud, facturen = 0;
  const gestart = new Promise(r => { begonnen = r; }), wacht = new Promise(r => { hervat = r; });
  const kern = { app: { post(p, ...f) { routes.set(p, f.at(-1)); } }, db,
    crypto: require('node:crypto'), POS_METHODS: ['contant'], supplierAuth() {},
    codebewijsZaak: { cadeaukaart: {} }, pickupCode: () => 'BON', save() {},
    logActivity() {}, sseToSupplier() {}, keuken: { boekVerkoopAf() {} },
    facturatie: { async boekMetCodenaam() {
      facturen++;
      assert.equal(bonVast, true, 'de boncommit gaat vóór de afzonderlijke factuurpoging');
      begonnen(); await wacht; return { ok: true, factuur: { id: 'F', nummer: 'RTG-2026-000001' } };
    } } };
  require('../server/routes/supplier/kassa/verkoop')(kern, {
    async eenmaligVast(_s, _z, b, werk) {
      if (b.idem === 'zelfde-bon' && oud) return { ...oud, herhaald: true };
      const r = await werk();
      if (b.idem === 'commit-fout') return { status: 503, error: 'commit niet bevestigd' };
      bonVast = true; oud = r; return r;
    }
  });
  const roep = idem => routes.get('/api/supplier/pos/sale')({ supplier: { code: 'Z', name: 'Zaak' },
    actor: { name: 'Medewerker' }, body: { total: 12, method: 'contant', idem } },
    { status() { return this; }, json(r) { antwoord = r; } });
  const klaar = roep('zelfde-bon');
  await Promise.race([gestart, klaar.then(() => { throw Error('De route miste de factuurpoging.'); })]);
  assert.equal(antwoord, undefined); hervat(); await klaar;
  assert.equal(antwoord.ok, true); assert.equal(antwoord.factuurOpen, false);
  assert.deepEqual(antwoord.factuur, { id: 'F', nummer: 'RTG-2026-000001' });
  const sale = JSON.stringify(antwoord.sale);
  await roep('zelfde-bon');
  assert.equal(antwoord.herhaald, true); assert.equal(antwoord.factuurOpen, true);
  assert.equal(JSON.stringify(antwoord.sale), sale); assert.equal(db.data.posSales.Z.length, 1);
  assert.equal(antwoord.sale.total, 12); assert.equal(facturen, 1);
  await roep('commit-fout'); assert.equal(antwoord.error, 'commit niet bevestigd'); assert.equal(facturen, 1);
});
