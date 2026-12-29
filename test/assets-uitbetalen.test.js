/* SHARED ASSETS: "UITBETAALD" BETEKENT DAT ER BETAALD IS.
   Tot 29 december 2026 zette het kantoor een terugkoop op uitbetaald en kreeg
   het lid bericht, ook als RTG Pay weigerde; en een ticket verhuisde naar de
   wachtlijst zonder dat de koper betaalde. Hier dwingt een valse betaalkant elke
   afloop af. Draai los: node --test test/assets-uitbetalen.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

function wereld(pay) {
  const db = { data: {} }, berichten = [];
  const m = require('../server/kern/assets')({ db, save() {}, crypto: require('node:crypto'),
    schoon: x => String(x || ''), notify: (key, b) => berichten.push([key, b.title]), pay });
  m.assetsOverzicht('verkoper');
  const a = db.data.sharedAssets[0];
  a.waarde = 900000; // een ticket van 3000 euro
  db.data.assetTickets.push({ id: 't1', assetId: a.id, assetNaam: a.naam, smaak: 'asset', status: 'actief',
    key: 'verkoper', codenaam: 'Verkoper', tier: 'rtg', vervaltOp: '2036-01-01', at: '2026-01-01T00:00:00.000Z' });
  return { db, m, a, berichten, ticket: () => db.data.assetTickets[0], sess: { key: 'verkoper', tier: 'rtg' } };
}
const wacht = (w) => w.db.data.assetWachtlijst.push({ id: 'w1', assetId: w.a.id, key: 'koper', codenaam: 'Koper', tier: 'rtg' });

test('weigert RTG Pay, dan blijft de terugkoop open en hoort het lid niets over uitbetalen', async () => {
  let goed = false; const sleutels = [];
  const w = wereld({ huisUit: async r => { sleutels.push(r.idem); return goed ? { ok: true } : { status: 400, error: 'Dat bedrag kan niet.' }; } });
  const v = (await w.m.assetUitstap(w.sess, 'Verkoper', 't1')).verzoek;
  const nee = await w.m.assetTerugkoopUit(v.id, 'kantoor');
  assert.equal(nee.status, 409);
  assert.match(nee.error, /blijft open/);
  assert.equal(w.db.data.assetTerugkoop[0].status, 'aangevraagd');
  assert.equal(w.ticket().status, 'uitstap-aangevraagd');
  assert.ok(!w.berichten.some(b => /uitbetaald/.test(b[1])));
  goed = true;
  const [een, twee] = await Promise.all([w.m.assetTerugkoopUit(v.id, 'kantoor'), w.m.assetTerugkoopUit(v.id, 'kantoor')]);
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
