/* SHARED ASSETS: "UITBETAALD" BETEKENT DAT ER BETAALD IS.
   Tot 29 december 2026 zette het kantoor een terugkoop op uitbetaald en kreeg
   het lid bericht, ook als RTG Pay weigerde; en een ticket verhuisde naar de
   wachtlijst zonder dat de koper betaalde. Hier dwingt een valse betaalkant elke
   afloop af. Draai los: node --test test/assets-uitbetalen.test.js */
'use strict';
process.env.RTG_MAGNAAT_TEST = '1';   // de voorbeeldobjecten bestaan alleen in Magnaat Test
const test = require('node:test');
const assert = require('node:assert/strict');

function wereld(pay, extra = {}) {
  // een eigen object: de drie voorbeelden bestaan sinds #839 alleen nog in Magnaat Test
  const db = { data: { sharedAssets: [{ id: 'proef-villa', naam: 'Proefvilla', soort: 'villa', icon: 'parasol', waarde: 6000000 }] } }, berichten = [];
  const m = require('../server/kern/assets')({ db, save() {}, crypto: require('node:crypto'),
    schoon: x => String(x || ''), notify: (key, b) => berichten.push([key, b.title]), pay, ...extra });
  m.assetsOverzicht('verkoper');
  const a = db.data.sharedAssets[0];
  a.waarde = 900000; // een ticket van 3000 euro
  db.data.assetTickets.push({ id: 't1', assetId: a.id, assetNaam: a.naam, smaak: 'asset', status: 'actief',
    key: 'verkoper', codenaam: 'Verkoper', tier: 'rtg', vervaltOp: '2036-01-01', at: '2026-01-01T00:00:00.000Z',
    betalingId: 'BW-1', overname: { slot: 'oud', centen: 300000, feeCenten: 9000 } });
  return { db, m, a, berichten, ticket: () => db.data.assetTickets[0], sess: { key: 'verkoper', tier: 'rtg' } };
}
const WIE = { door: 'user-7', tweede: 'user-8' };
const wacht = (w) => w.db.data.assetWachtlijst.push({ id: 'w1', assetId: w.a.id, key: 'koper', codenaam: 'Koper', tier: 'rtg' });

test('weigert RTG Pay, dan blijft de terugkoop open en hoort het lid niets over uitbetalen', async () => {
  let goed = false; const sleutels = [];
  const w = wereld({ huisUit: async r => { sleutels.push(r.idem); return goed ? { ok: true } : { status: 400, error: 'Dat bedrag kan niet.' }; } });
  const v = (await w.m.assetUitstap(w.sess, 'Verkoper', 't1')).verzoek;
  const nee = await w.m.assetTerugkoopUit(v.id, WIE);
  assert.equal(nee.status, 409);
  assert.match(nee.error, /blijft open/);
  assert.equal(w.db.data.assetTerugkoop[0].status, 'aangevraagd');
  assert.equal(w.ticket().status, 'uitstap-aangevraagd');
  assert.ok(!w.berichten.some(b => /uitbetaald/.test(b[1])));
  goed = true;
  const [een, twee] = await Promise.all([w.m.assetTerugkoopUit(v.id, WIE), w.m.assetTerugkoopUit(v.id, WIE)]);
  assert.ok(een.ok && twee.ok);
  assert.equal(new Set(sleutels).size, 1, 'elke poging is dezelfde betaling');
  assert.equal(w.db.data.assetKas[w.a.id], -300000, 'de poolkas betaalt een keer');
  assert.equal(w.berichten.filter(b => /uitbetaald/.test(b[1])).length, 1);
});

test('de wachtlijst neemt pas over als de koper echt betaald heeft', async () => {
  const w = wereld({ huisIn: async () => ({ status: 402, error: 'Te weinig saldo.' }), huisUit: async () => assert.fail('er is niets om uit te betalen') });
  wacht(w);
  assert.equal((await w.m.assetUitstap(w.sess, 'Verkoper', 't1')).soort, 'terugkoop-aangevraagd');
  assert.equal(w.ticket().key, 'verkoper');
  assert.equal(w.db.data.assetWachtlijst.length, 1);

  const b = wereld({ huisIn: async () => ({ ok: true }), huisUit: async () => ({ ok: true }) });
  wacht(b);
  const [een, twee] = await Promise.all([b.m.assetUitstap(b.sess, 'Verkoper', 't1'), b.m.assetUitstap(b.sess, 'Verkoper', 't1')]);
  assert.equal(een.soort, 'overdracht');
  assert.equal(twee.status, 409, 'een tweede tik tijdens de betaling');
  assert.equal(b.ticket().key, 'koper');
  assert.equal(b.db.data.assetWachtlijst.length, 0);
});

test('kan de verkoper niet betaald worden, dan krijgt de koper zijn geld terug', async () => {
  const uit = [];
  const w = wereld({ huisIn: async () => ({ ok: true }), huisUit: async r => { uit.push(r); return r.aanCodenaam === 'Koper' ? { ok: true } : { status: 404, error: 'onbekend' }; } });
  wacht(w);
  assert.equal((await w.m.assetUitstap(w.sess, 'Verkoper', 't1')).soort, 'terugkoop-aangevraagd');
  assert.equal(uit.at(-1).aanCodenaam, 'Koper');
  assert.ok(uit.at(-1).centen > 300000, 'de koopsom met de overdrachtsfee');
  assert.equal(w.ticket().key, 'verkoper');
});

/* MISBRUIK (29 december 2026): de vier wegen waarlangs geld naar de verkeerde kon. */
test('terugkoop: twee verschillende mensen, en nooit de houder zelf', async () => {
  const w = wereld({ huisUit: async () => assert.fail('er mag niets bewegen') });
  const v = (await w.m.assetUitstap(w.sess, 'Verkoper', 't1')).verzoek;
  for (const wie of [{}, { door: 'user-7' }, { door: 'user-7', tweede: 'user-7' }, { door: 'verkoper', tweede: 'user-8' }, { door: 'user-7', tweede: 'verkoper' }])
    assert.equal((await w.m.assetTerugkoopUit(v.id, wie)).status, 403, JSON.stringify(wie));
  assert.equal(w.db.data.assetTerugkoop[0].status, 'aangevraagd');
});

test('binnen de bedenktijd is uitstappen herroepen, en zonder echte betaling komt er geen geld uit', async () => {
  const w = wereld({}), t = w.ticket();
  t.at = new Date().toISOString();
  const vers = await w.m.assetUitstap(w.sess, 'Verkoper', 't1');
  assert.equal(vers.status, 409); assert.match(vers.error, /bedenktijd/);
  t.at = '2026-01-01T00:00:00.000Z'; t.overname = null;
  for (const [status, mag] of [[null, false], ['CONTROLE_NODIG', false], ['TERUGBETAALD', false], ['BEVESTIGD', true]]) {
    const x = wereld({}, { betaalWaarheid: { registreerAfhandeling() {}, van: () => status && { status } } });
    x.ticket().overname = null;
    const r = await x.m.assetUitstap(x.sess, 'Verkoper', 't1');
    assert.equal(!!r.ok, mag, String(status) + ' ' + JSON.stringify(r));
  }
});

test('het geld gaat naar de RTG Rekening, en een onzekere poging wisselt niet van weg', async () => {
  let iban = null, antwoord = { status: 503, onzeker: true, error: 'onbekend' }; const naarBank = [], naarPay = [];
  const bank = () => ({ bankBetaalrekeningVan: () => iban, bankHuisUit: async r => { naarBank.push(r); return { ok: true, boeking: 'B1' }; } });
  const w = wereld({ huisUit: async r => { naarPay.push(r); return antwoord; } }, { bank });
  const v = (await w.m.assetUitstap(w.sess, 'Verkoper', 't1')).verzoek;
  assert.equal((await w.m.assetTerugkoopUit(v.id, WIE)).status, 409);
  iban = 'NL00RTG1'; // het lid opent intussen een rekening
  assert.equal(w.m.assetTerugkoopAfwijzen(v.id, { door: 'user-7', reden: 'Toch maar niet doen.' }).status, 409, 'er loopt al een betaling');
  antwoord = { status: 400, error: 'geweigerd' };
  assert.equal((await w.m.assetTerugkoopUit(v.id, WIE)).status, 409);
  assert.equal(naarBank.length, 0, 'na een onzekere poging blijft het dezelfde weg');
  assert.ok((await w.m.assetTerugkoopUit(v.id, WIE)).ok, 'na een duidelijke weigering mag de rekening');
  assert.deepEqual(naarBank.map(r => [r.iban, r.centen, r.codenaam]), [['NL00RTG1', 300000, 'Verkoper']]);
  assert.equal(new Set(naarPay.map(r => r.idem)).size, 1);

  const groot = wereld({ huisUit: async () => assert.fail('te groot voor RTG Pay') });
  groot.a.waarde = 3000000;
  const g = (await groot.m.assetUitstap(groot.sess, 'Verkoper', 't1')).verzoek;
  assert.match((await groot.m.assetTerugkoopUit(g.id, WIE)).error, /RTG Rekening/);
  assert.ok(groot.m.assetTerugkoopAfwijzen(g.id, { door: 'user-7', reden: 'Het lid wil het ticket houden.' }).ok);
  assert.equal(groot.ticket().status, 'actief', 'het lid houdt zijn ticket');
});

test('een overgenomen ticket herroepen betaalt de overnemer terug, niet de eerste koper', async () => {
  const uit = [];
  const w = wereld({ huisIn: async () => ({ ok: true }), huisUit: async r => { uit.push(r); return { ok: true }; } },
    { betaalWaarheid: { registreerAfhandeling() {}, van: () => ({ status: 'BEVESTIGD' }), betaalTerug: async () => assert.fail('dit ging naar de eerste koper') } });
  wacht(w);
  assert.equal((await w.m.assetUitstap(w.sess, 'Verkoper', 't1')).soort, 'overdracht');
  assert.equal(w.ticket().betalingId, null);
  const kas = w.db.data.assetKas[w.a.id];
  const [een, twee] = await Promise.all([w.m.assetHerroep({ key: 'koper' }, 'Koper', 't1'), w.m.assetHerroep({ key: 'koper' }, 'Koper', 't1')]);
  assert.ok(een.ok, JSON.stringify(een)); assert.ok(twee.error, 'een dubbeltik');
  const terug = uit.filter(r => /Herroeping/.test(r.oms));
  assert.deepEqual(terug.map(r => [r.aanCodenaam, r.centen]), [['Koper', w.ticket().overname.centen]]);
  assert.equal(w.ticket().status, 'herroepen');
  assert.equal(kas - w.db.data.assetKas[w.a.id], w.ticket().overname.feeCenten);
});
