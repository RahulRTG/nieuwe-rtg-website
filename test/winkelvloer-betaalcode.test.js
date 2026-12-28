/* AFREKENEN OP DE WINKELVLOER MET EEN BETAALCODE: EERST DE BON, DAN HET GELD (server/kern/retail/afrekenen.js).
   Een betaalcode wordt geind met een eigen vastlegging, halverwege het verzoek, en het verzoek zelf kan daarna nog
   botsen. Wat bij het geld hoort, moet er dus eerder staan dan het geld.

   De echte winkelvloer achter de echte verzoekgrens van PostgreSQL (./lib/verzoekdeur.js); alleen het innen zelf is
   nagespeeld. Gekeken wordt naar wat in de DATABASE staat. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opzet, save, state } = require('./lib/verzoekdeur');

const VSKU = 'JURK-M';
const zaak = () => ({ code: 'MODE', caps: ['retail'], klanten: {},
  artikelen: [{ id: 'a1', naam: 'Jurk', price: 40, varianten: [{ vsku: VSKU, kleur: 'zwart', maat: 'M', voorraad: 5 }] }] });

/* `kassa(bon, code)` speelt RTG Pay: wat hij teruggeeft is de uitkomst. `geind` is wat er is afgeschreven. */
async function vloer(t, kassa) {
  const geind = [];
  const basis = { suppliers: [zaak()], posSales: {}, retailApart: [{ id: 'r1', key: 'user-9', vsku: VSKU, status: 'apart' }] };
  const k = await opzet(t, basis, (app, bewerkCollectie) => {
    const retail = require('../server/kern/retail').maakRetail({ db: { get data() { return state.db.data; }, capsVan: s => s.caps }, save, crypto,
      findSupplier: code => state.db.data.suppliers.find(s => s.code === code), sseToSupplier() {}, sseToOffice() {},
      accounts: { getUserById: id => ({ id }) }, bewerkCollectie });
    app.post('/verkoop', async (q, r) => {
      const uit = await retail.verkoop(state.db.data.suppliers[0], q.body, { name: 'Sam' }, async bon => {
        const p = await kassa(bon, q.body.payCode);
        if (!p.error) geind.push([bon.id, bon.total]);
        return p;
      });
      r.status(uit.error ? uit.status : 200).json(uit);
    });
    app.post('/bon', (q, r) => r.json(retail.bonBeeld(state.db.data.suppliers[0], q.body.id)));
  });
  return { ...k, geind,
    koop: (payCode, extra) => k.post('/verkoop', { method: 'rtgpay', payCode, regels: [{ vsku: VSKU, aantal: 1 }], ...extra }),
    voorraad: () => k.bewaard('suppliers')[0].artikelen[0].varianten[0].voorraad,
    klant: () => ((k.bewaard('suppliers')[0].klanten['user-9'] || {}).historie || []).map(h => [h.sku, h.bedrag]),
    bonnen: () => (k.bewaard('posSales').MODE || []) };
}
const betaald = async () => ({ van: 'Kobalt' });

test('betaald: een bon met wie er betaalde, een stuk minder, en de aankoop bij de klant', async t => {
  const k = await vloer(t, betaald);
  const r = await k.koop('CODE-1', { klantKey: 'user-9' });
  assert.deepEqual([r.status, r.body.sale.betaler, r.body.sale.betaling], [200, 'Kobalt', undefined]);
  assert.deepEqual(k.bonnen().map(b => [b.total, b.betaler, b.betaling]), [[40, 'Kobalt', undefined]]);
  assert.deepEqual([k.voorraad(), k.klant(), k.bewaard('retailApart')[0].status], [4, [[VSKU, 40]], 'opgehaald']);
});

test('de bon ligt vast voordat er geld beweegt', async t => {
  let gezien;
  const k = await vloer(t, async bon => { gezien = [k.voorraad(), k.bonnen().map(b => [b.id === bon.id, !!b.betaling])]; return betaald(); });
  await k.koop('CODE-1');
  assert.deepEqual(gezien, [4, [[true, true]]]);
});

test('verkopen twee kassa\'s tegelijk hetzelfde artikel, dan is er bij elke betaling een bon', async t => {
  const k = await vloer(t, betaald);
  k.motor.traag = 30;
  const uit = await Promise.all(['CODE-1', 'CODE-2', 'CODE-3'].map(c => k.koop(c)));
  const gelukt = uit.filter(r => r.status === 200);
  assert.ok(gelukt.length >= 1 && uit.every(r => [200, 409].includes(r.status)), JSON.stringify(uit.map(r => r.status)));
  assert.deepEqual(k.geind.map(g => g[0]).sort(), gelukt.map(r => r.body.sale.id).sort(), 'wie "laad opnieuw" kreeg, heeft niet betaald');
  assert.deepEqual(k.bonnen().map(b => b.id).sort(), k.geind.map(g => g[0]).sort());
  assert.equal(k.voorraad(), 5 - gelukt.length);
});

test('geweigerd: de bon is teruggedraaid, het stuk hangt er weer, en bij de klant staat geen aankoop', async t => {
  const k = await vloer(t, async () => ({ status: 402, error: 'Te weinig saldo.' }));
  const r = await k.koop('CODE-1', { klantKey: 'user-9' });
  assert.deepEqual([r.status, r.body.error], [402, 'Te weinig saldo.']);
  const [tegen, bon] = k.bonnen();
  assert.deepEqual([bon.geannuleerd.grond, bon.betaling, tegen.vanBon === bon.id, tegen.total], ['betaling-mislukt', undefined, true, -40]);
  assert.deepEqual([k.voorraad(), k.klant()], [5, []]);
  assert.deepEqual(k.bewaard('retailApart'), [{ id: 'r1', key: 'user-9', vsku: VSKU, status: 'apart' }], 'en wat voor hem apart lag, ligt weer apart');
});

test('na het geld verandert alleen de bon nog: werk van een ander bij de winkels zet de verkoop niet om', async t => {
  const k = await vloer(t, async () => { await k.zet(d => { d.suppliers[0].artikelen[0].price = 45; }); return betaald(); });
  const r = await k.koop('CODE-1', { klantKey: 'user-9' });
  assert.deepEqual([r.status, k.bonnen()[0].betaler, k.klant()], [200, 'Kobalt', [[VSKU, 40]]]);
  assert.equal(k.bewaard('suppliers')[0].artikelen[0].price, 45);
});

test('ook een huis dat even geen betalingen aanneemt is een nee, en geen open bon', async t => {
  const k = await vloer(t, async () => ({ status: 503, error: 'Nu even niet.', capability: 'geld.intern_saldo' }));
  assert.equal((await k.koop('CODE-1')).status, 503);
  assert.deepEqual([k.bonnen().length, k.voorraad()], [2, 5]);
});

test('geen uitsluitsel: de bon blijft open, en dezelfde code maakt DIE bon af', async t => {
  const beurten = [{ status: 503, error: 'Het grootboek gaf geen antwoord.' }, { status: 409, error: 'Nog bezig.' }];
  const gevraagd = [];
  const k = await vloer(t, async bon => { gevraagd.push(bon.id); return beurten.shift() || betaald(); });
  const eerste = await k.koop('CODE-1', { klantKey: 'user-9' });
  assert.equal(eerste.status, 503);
  assert.match(eerste.body.error, /staat open.*dezelfde code/);
  const [bon] = k.bonnen();
  assert.deepEqual([k.bonnen().length, !!bon.betaling, k.voorraad()], [1, true, 4]);
  assert.equal(JSON.stringify(bon).includes('CODE-1'), false, 'de code zelf staat niet op de bon');
  assert.equal((await k.post('/bon', { id: bon.id })).body.betalingOpen, true);
  const bezig = await k.koop('CODE-1');
  assert.deepEqual([bezig.status, bezig.body.error, k.bonnen().length, k.voorraad()], [409, eerste.body.error, 1, 4], '"nog bezig" zegt niets over de eerste poging');
  const klaar = await k.koop(' code-1');
  assert.deepEqual([klaar.status, klaar.body.sale.id, klaar.body.sale.betaler], [200, bon.id, 'Kobalt']);
  assert.deepEqual(new Set(gevraagd), new Set([bon.id]), 'steeds dezelfde bon, dus dezelfde sleutel');
  assert.deepEqual([k.bonnen().length, k.voorraad(), k.klant()], [1, 4, [[VSKU, 40]]]);
  assert.equal((await k.post('/bon', { id: bon.id })).body.betalingOpen, false);
  // een volgende code is een volgende verkoop
  assert.notEqual((await k.koop('CODE-2')).body.sale.id, bon.id);
});

for (const [wat, nee] of [['te weinig saldo', { status: 402, error: 'Te weinig saldo.' }],
  ['een code die nooit bij deze bon is gebruikt', { status: 404, error: 'Deze betaalcode is niet (meer) geldig.' }],
  ['een poort die dicht is', { status: 503, error: 'Nu even niet.', capability: 'geld.intern_saldo' }]]) {
  test('een hervatte bon die alsnog een nee krijgt, draait terug: ' + wat, async t => {
    const beurten = [{ status: 503, error: 'Geen antwoord.' }, nee];
    const k = await vloer(t, async () => beurten.shift());
    await k.koop('CODE-1');
    const r = await k.koop('CODE-1');
    assert.deepEqual([r.status, r.body.error], [nee.status, nee.error]);
    assert.deepEqual([k.bonnen().length, k.voorraad(), k.bonnen().some(b => b.betaling)], [2, 5, false]);
  });
}

test('een ondertekende code zegt na afloop niet meer of het geld binnen is: de bon blijft open, en een mens kijkt', async t => {
  const beurten = [{ status: 503, error: 'Geen antwoord.' }, { status: 404, error: 'Deze code is weg.' }];
  const k = await vloer(t, async () => beurten.shift());
  await k.koop('RTG1.a.b');
  const r = await k.koop('RTG1.a.b');
  assert.equal(r.status, 404);
  assert.match(r.body.error, /de bon staat nog open\. Kijk bij RTG Pay/);
  assert.deepEqual([k.bonnen().length, !!k.bonnen()[0].betaling, k.voorraad()], [1, true, 4]);
});

test('valt het innen om, dan is dat ook geen uitsluitsel', async t => {
  const k = await vloer(t, async () => { throw new Error('verbinding weg'); });
  const echt = console.error, regels = []; console.error = (...a) => regels.push(a.join(' '));
  let r; try { r = await k.koop('CODE-1'); } finally { console.error = echt; }
  assert.deepEqual([r.status, k.bonnen().length, !!k.bonnen()[0].betaling], [503, 1, true]);
  assert.match(regels.join('\n'), /blijft open: verbinding weg/);
});

test('contant blijft een vastlegging, met de aankoop erbij', async t => {
  const k = await vloer(t, async () => assert.fail('hier komt geen betaalcode aan te pas'));
  const voor = k.motor.commits.length;
  const r = await k.koop(undefined, { method: 'contant', klantKey: 'user-9' });
  assert.deepEqual([r.status, r.body.sale.betaling, k.voorraad(), k.klant()], [200, undefined, 4, [[VSKU, 40]]]);
  assert.equal(k.motor.commits.length - voor, 1);
});
